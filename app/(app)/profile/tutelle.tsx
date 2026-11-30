/**
 * app/(app)/profile/tutelle.tsx — les tutelles, passées au système (phase F).
 *
 * Écran hérité (§5.2). Trois corrections en chemin.
 *
 * ── 🔴 Le bouton « Contribuer pour X » menait à une route inexistante ───────
 *
 *     router.push(`/(app)/donate?beneficiary=${member.id}` as any)
 *
 * `(app)` est un **groupe** : il ne fait pas partie de l'URL. La route réelle
 * est `/donate`. Le `as any` — posé pour faire taire `typedRoutes`, qui refusait
 * précisément cette chaîne — a masqué l'erreur pendant tout ce temps. C'est le
 * seul bouton de l'écran qui fasse quelque chose, et il ne le faisait pas.
 *
 * Écrit maintenant sous la forme objet, comme partout ailleurs :
 * `{ pathname: "/donate", params: { beneficiary } }` — vérifiée par
 * `typedRoutes`, donc impossible à casser en silence.
 *
 * ── Huit couleurs hors palette ──────────────────────────────────────────────
 *
 * `RELATION_COLORS` attribuait une couleur par lien de parenté — indigo pour le
 * père, rose pour la mère, ambre pour la fille… — et, à défaut, tirait dans une
 * palette de six teintes par hachage du mot. Aucune de ces quatorze couleurs
 * n'appartient au produit. Elles disparaissent au profit d'`Avatar` et de
 * `TutelleCard`, qui existaient depuis la phase B **sans aucun appelant** hors
 * de la galerie : cet écran est leur foyer naturel.
 *
 * ── Le formulaire dépliant ──────────────────────────────────────────────────
 *
 * Il restait sous la liste, derrière un bouton qui basculait entre « Ajouter un
 * membre » et « Fermer le formulaire ». Sur une liste de six proches, il fallait
 * dérouler tout l'écran pour le trouver. Il passe en feuille modale — même
 * mécanique que `Select`.
 *
 * ── Ce que l'écran ne peut pas faire ────────────────────────────────────────
 *
 * ── ✅ Modifier et retirer, ouverts au lot 4 ─────────────────────────────────
 *
 * L'écran ne savait que CRÉER, et une faute de frappe dans le nom d'un proche
 * était définitive. Le point d'API existait pourtant depuis toujours :
 * `TutelleViewSet` est un `ModelViewSet` complet dont le `get_queryset` est
 * borné à `tutor=request.user` — il ne manquait que le câblage.
 *
 * La feuille sert donc les deux gestes, création et correction. Le retrait est
 * une `Alert` de confirmation, pas un balayage : sur une liste de six proches
 * qu'on touche deux fois par an, un geste destructeur ne doit pas pouvoir
 * partir tout seul.
 *
 * ⚠ Retirer une tutelle N'EFFACE AUCUN Jëf. Les dons déjà faits en son nom
 * restent au registre — c'est dit dans la confirmation, parce que c'est
 * exactement ce qu'on craint en appuyant.
 *
 * ── Le rattachement au compte du proche (2026-11-30) ────────────────────────
 *
 * Les deux côtés vivent ici, et c'est ici qu'ouvrent les notifications
 * (`/dashboard/tutelles` → `/profile/tutelle`) :
 *
 *   · le TUTEUR demande, sur une fiche, le rattachement au compte qui porte
 *     tel numéro — exact, sans recherche par nom ; il peut annuler sa demande
 *     ou retirer le lien ;
 *   · le PROCHE voit, en tête, « Ceux qui vous portent » : il accepte ou
 *     refuse une demande, et peut se détacher.
 *
 * Accepter fait apparaître d'un coup tous les Jëfs faits en son nom, y
 * compris ceux d'avant le lien : rien n'est copié, l'historique se calcule.
 */
import { useCallback, useEffect, useState } from "react";
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { Heart, Link2, Pencil, Trash2, UserPlus } from "lucide-react-native";

import { Avatar } from "@/components/ui/Avatar";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ErrorState } from "@/components/ui/EmptyState";
import { Input } from "@/components/ui/Input";
import { ScreenHeader } from "@/components/ui/ScreenHeader";
import { SkeletonTutelleCard } from "@/components/ui/Skeleton";
import { TutelleCard, TutelleEmptyState } from "@/components/profile/TutelleCard";
import { messageApi } from "@/lib/api";
import { ContentService } from "@/lib/content.service";
import type { Tutelle, TutellePortee } from "@/types/content.types";
import {
  GUTTER,
  HIT,
  Ink,
  Radius,
  Shadow,
  Space,
  Status,
  Surface,
  Type,
  UIType,
  Violet,
  continuous,
} from "@/theme";

interface State {
  status: "loading" | "ready" | "failed";
  tutelles: Tutelle[];
  /** Les fiches d'AUTRES membres qui me visent : demandes et liens acceptés. */
  portent: TutellePortee[];
}

/** L'échec de « Ceux qui vous portent » n'est pas fatal : on montre ses proches. */
async function fetchTutelles(): Promise<State> {
  try {
    const [tutelles, portent] = await Promise.all([
      ContentService.getTutelles(),
      ContentService.getTutellesQuiMePortent().catch(() => [] as TutellePortee[]),
    ]);
    return { status: "ready", tutelles, portent };
  } catch {
    return { status: "failed", tutelles: [], portent: [] };
  }
}

const nomDe = (t: { first_name: string; last_name: string }) =>
  `${t.first_name} ${t.last_name}`.trim();

export default function TutelleScreen() {
  const router = useRouter();
  const [state, setState] = useState<State>({ status: "loading", tutelles: [], portent: [] });
  /** La fiche dont on demande le rattachement — `null` : feuille fermée. */
  const [linking, setLinking] = useState<Tutelle | null>(null);
  /** Le geste en cours (`accepter-12`, `delier-4`…) : un seul bouton tourne. */
  const [busy, setBusy] = useState<string | null>(null);
  /** `null` = création. Une tutelle = correction de celle-là. */
  const [editing, setEditing] = useState<Tutelle | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [removing, setRemoving] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    fetchTutelles().then((next) => {
      if (active) setState(next);
    });
    return () => {
      active = false;
    };
  }, []);

  const reload = useCallback(() => {
    setState((previous) => ({ ...previous, status: "loading" }));
    fetchTutelles().then(setState);
  }, []);

  const onCreated = useCallback((created: Tutelle) => {
    setState((previous) => ({ ...previous, tutelles: [created, ...previous.tutelles] }));
    setFormOpen(false);
  }, []);

  const onUpdated = useCallback((saved: Tutelle) => {
    setState((previous) => ({
      ...previous,
      tutelles: previous.tutelles.map((t) => (t.id === saved.id ? saved : t)),
    }));
    setFormOpen(false);
    setEditing(null);
  }, []);

  const openCreate = useCallback(() => {
    setEditing(null);
    setFormOpen(true);
  }, []);

  const openEdit = useCallback((tutelle: Tutelle) => {
    setEditing(tutelle);
    setFormOpen(true);
  }, []);

  /*
    La confirmation nomme la personne et dit ce qui NE disparaît pas. « Êtes-vous
    sûr ? » ne renseigne sur rien ; ce qu'on veut savoir avant d'appuyer, c'est
    si les Jëfs déjà faits pour ce proche s'en vont avec lui.
  */
  const remove = useCallback((tutelle: Tutelle) => {
    const nom = `${tutelle.first_name} ${tutelle.last_name}`.trim();
    Alert.alert(
      `Retirer ${nom} ?`,
      "Vous ne pourrez plus contribuer en son nom. Les Jëfs déjà faits pour cette personne restent à votre registre.",
      [
        { text: "Annuler", style: "cancel" },
        {
          text: "Retirer",
          style: "destructive",
          onPress: async () => {
            setRemoving(tutelle.id);
            try {
              await ContentService.deleteTutelle(tutelle.id);
              setState((previous) => ({
                ...previous,
                tutelles: previous.tutelles.filter((t) => t.id !== tutelle.id),
              }));
            } catch {
              Alert.alert("Retrait impossible", "Le proche n'a pas pu être retiré. Réessayez.");
            } finally {
              setRemoving(null);
            }
          },
        },
      ],
    );
  }, []);

  const remplacer = useCallback((saved: Tutelle) => {
    setState((previous) => ({
      ...previous,
      tutelles: previous.tutelles.map((t) => (t.id === saved.id ? saved : t)),
    }));
  }, []);

  /** Un geste réseau, un bouton qui tourne, une alerte lisible en cas d'échec. */
  const geste = useCallback(
    async (cle: string, titreEchec: string, action: () => Promise<void>) => {
      setBusy(cle);
      try {
        await action();
      } catch (error) {
        Alert.alert(titreEchec, messageApi(error, "Réessayez dans un instant."));
      } finally {
        setBusy(null);
      }
    },
    [],
  );

  // ── Côté tuteur ──────────────────────────────────────────────────────────

  const annulerDemande = useCallback(
    (tutelle: Tutelle) =>
      geste(`annuler-${tutelle.id}`, "Annulation impossible", async () => {
        remplacer(await ContentService.annulerRattachement(tutelle.id));
      }),
    [geste, remplacer],
  );

  const delier = useCallback(
    (tutelle: Tutelle) => {
      const nom = nomDe(tutelle);
      Alert.alert(
        `Retirer le lien avec le compte de ${nom} ?`,
        "Ce proche ne verra plus les Jëfs faits en son nom. Ces Jëfs restent à votre registre, à son nom.",
        [
          { text: "Annuler", style: "cancel" },
          {
            text: "Retirer le lien",
            style: "destructive",
            onPress: () =>
              geste(`delier-${tutelle.id}`, "Retrait impossible", async () => {
                remplacer(await ContentService.delierTutelle(tutelle.id));
              }),
          },
        ],
      );
    },
    [geste, remplacer],
  );

  // ── Côté proche ──────────────────────────────────────────────────────────

  const accepter = useCallback(
    (fiche: TutellePortee) =>
      geste(`accepter-${fiche.id}`, "Acceptation impossible", async () => {
        await ContentService.accepterRattachement(fiche.id);
        setState((previous) => ({
          ...previous,
          portent: previous.portent.map((p) =>
            p.id === fiche.id ? { ...p, link_status: "linked" } : p,
          ),
        }));
      }),
    [geste],
  );

  const retirerDeLaListe = useCallback((id: number) => {
    setState((previous) => ({
      ...previous,
      portent: previous.portent.filter((p) => p.id !== id),
    }));
  }, []);

  const refuser = useCallback(
    (fiche: TutellePortee) => {
      Alert.alert(
        "Refuser la demande ?",
        "La personne qui vous porte en sera informée. Elle pourra toujours contribuer en votre nom, sans que vous le voyiez ici.",
        [
          { text: "Annuler", style: "cancel" },
          {
            text: "Refuser",
            style: "destructive",
            onPress: () =>
              geste(`refuser-${fiche.id}`, "Refus impossible", async () => {
                await ContentService.refuserRattachement(fiche.id);
                retirerDeLaListe(fiche.id);
              }),
          },
        ],
      );
    },
    [geste, retirerDeLaListe],
  );

  const detacher = useCallback(
    (fiche: TutellePortee) => {
      Alert.alert(
        `Vous détacher de ${fiche.tutor_name} ?`,
        "Vous ne verrez plus les Jëfs faits en votre nom. Ils restent au registre.",
        [
          { text: "Annuler", style: "cancel" },
          {
            text: "Me détacher",
            style: "destructive",
            onPress: () =>
              geste(`detacher-${fiche.id}`, "Impossible de vous détacher", async () => {
                await ContentService.detacherTutelle(fiche.id);
                retirerDeLaListe(fiche.id);
              }),
          },
        ],
      );
    },
    [geste, retirerDeLaListe],
  );

  const donateFor = useCallback(
    (tutelle: Tutelle) => {
      router.push({
        pathname: "/donate",
        params: { beneficiary: String(tutelle.id) },
      });
    },
    [router],
  );

  return (
    <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>
      <ScreenHeader
        title="Mes tutelles"
        onBack={() => router.back()}
        right={{
          icon: <UserPlus size={20} color={Ink[900]} strokeWidth={1.5} />,
          accessibilityLabel: "Ajouter une tutelle",
          onPress: openCreate,
        }}
      />

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {state.portent.length > 0 ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Ceux qui vous portent</Text>
            {state.portent.map((fiche) => (
              <PorteurCard
                key={fiche.id}
                fiche={fiche}
                busy={busy}
                onAccept={() => accepter(fiche)}
                onRefuse={() => refuser(fiche)}
                onDetach={() => detacher(fiche)}
              />
            ))}
          </View>
        ) : null}

        {state.portent.length > 0 ? <Text style={styles.sectionTitle}>Vos proches</Text> : null}

        <Text style={styles.lead}>
          Porter un proche, c&apos;est contribuer aux Ndiguels en son nom. Les
          personnes enregistrées ici apparaissent au moment du Jëf.
        </Text>

        {state.status === "loading" ? (
          <View style={styles.list}>
            <SkeletonTutelleCard />
            <SkeletonTutelleCard />
          </View>
        ) : null}

        {state.status === "failed" ? (
          <ErrorState body="Vos tutelles n'ont pas pu être chargées." onRetry={reload} />
        ) : null}

        {state.status === "ready" && state.tutelles.length === 0 ? (
          <TutelleEmptyState onAdd={openCreate} />
        ) : null}

        {state.tutelles.length > 0 ? (
          <View style={styles.list}>
            {state.tutelles.map((tutelle) => (
              <View key={tutelle.id} style={styles.entry}>
                <TutelleCard
                  name={`${tutelle.first_name} ${tutelle.last_name}`.trim()}
                  relation={tutelle.relation}
                  avatarUri={tutelle.avatar_url}
                />
                <View style={styles.actions}>
                  <Pressable
                    onPress={() => donateFor(tutelle)}
                    accessibilityRole="button"
                    accessibilityLabel={`Contribuer pour ${tutelle.first_name}`}
                    style={({ pressed }) => [styles.donate, pressed && styles.pressed]}
                  >
                    <Heart size={14} color={Violet[700]} strokeWidth={1.75} />
                    <Text style={styles.donateText}>Contribuer pour {tutelle.first_name}</Text>
                  </Pressable>

                  {/*
                    Corriger et retirer sont des gestes secondaires : ils se
                    tiennent en retrait, en icône, quand « Contribuer » garde le
                    libellé. C'est le geste qu'on vient faire ici.
                  */}
                  <Pressable
                    onPress={() => openEdit(tutelle)}
                    accessibilityRole="button"
                    accessibilityLabel={`Corriger la fiche de ${tutelle.first_name}`}
                    hitSlop={6}
                    style={({ pressed }) => [styles.iconAction, pressed && styles.pressed]}
                  >
                    <Pencil size={16} color={Ink[500]} strokeWidth={1.7} />
                  </Pressable>
                  <Pressable
                    onPress={() => remove(tutelle)}
                    disabled={removing === tutelle.id}
                    accessibilityRole="button"
                    accessibilityLabel={`Retirer ${tutelle.first_name}`}
                    hitSlop={6}
                    style={({ pressed }) => [styles.iconAction, pressed && styles.pressed]}
                  >
                    <Trash2
                      size={16}
                      color={removing === tutelle.id ? Ink[300] : Status.error}
                      strokeWidth={1.7}
                    />
                  </Pressable>
                </View>
                <LienCompte
                  tutelle={tutelle}
                  busy={busy}
                  onLink={() => setLinking(tutelle)}
                  onCancel={() => annulerDemande(tutelle)}
                  onUnlink={() => delier(tutelle)}
                />
              </View>
            ))}
          </View>
        ) : null}

        {state.tutelles.length > 0 ? (
          <Button
            label="Ajouter un proche"
            variant="outline"
            icon={<UserPlus size={16} color={Violet[900]} strokeWidth={1.75} />}
            onPress={openCreate}
          />
        ) : null}
      </ScrollView>

      {/* La `key` remonte la feuille à chaque changement de cible : c'est elle
          qui repose les champs, sans effet de synchronisation. */}
      <TutelleSheet
        key={editing?.id ?? "nouvelle"}
        visible={formOpen}
        tutelle={editing}
        onClose={() => {
          setFormOpen(false);
          setEditing(null);
        }}
        onCreated={onCreated}
        onUpdated={onUpdated}
      />

      <RattachementSheet
        key={linking ? `lien-${linking.id}` : "lien"}
        tutelle={linking}
        onClose={() => setLinking(null)}
        onSent={(saved) => {
          remplacer(saved);
          setLinking(null);
        }}
      />
    </SafeAreaView>
  );
}

/**
 * L'état du lien sous une fiche, côté TUTEUR — une ligne, un geste.
 *
 *   aucun     « Rattacher à son compte »
 *   attente   « Demande envoyée au +221… » · Annuler
 *   lié       « Compte lié » · Retirer le lien
 */
function LienCompte({
  tutelle,
  busy,
  onLink,
  onCancel,
  onUnlink,
}: {
  tutelle: Tutelle;
  busy: string | null;
  onLink: () => void;
  onCancel: () => void;
  onUnlink: () => void;
}) {
  if (tutelle.link_status === "linked") {
    return (
      <View style={styles.lien}>
        <Badge label="Compte lié" tone="active" />
        <Text style={styles.lienTexte} numberOfLines={1}>
          {tutelle.phone ?? "Voit les Jëfs faits en son nom"}
        </Text>
        <LienAction
          label="Retirer le lien"
          onPress={onUnlink}
          disabled={busy === `delier-${tutelle.id}`}
          tone="danger"
        />
      </View>
    );
  }
  if (tutelle.link_status === "pending") {
    return (
      <View style={styles.lien}>
        <Badge label="En attente" tone="upcoming" />
        <Text style={styles.lienTexte} numberOfLines={1}>
          Demande envoyée au {tutelle.pending_phone}
        </Text>
        <LienAction
          label="Annuler"
          onPress={onCancel}
          disabled={busy === `annuler-${tutelle.id}`}
        />
      </View>
    );
  }
  return (
    <Pressable
      onPress={onLink}
      accessibilityRole="button"
      accessibilityLabel={`Rattacher la fiche de ${tutelle.first_name} à son compte`}
      style={({ pressed }) => [styles.lienBouton, pressed && styles.pressed]}
    >
      <Link2 size={14} color={Violet[700]} strokeWidth={1.75} />
      <Text style={styles.lienBoutonTexte}>Rattacher à son compte</Text>
    </Pressable>
  );
}

function LienAction({
  label,
  onPress,
  disabled,
  tone = "neutral",
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  tone?: "neutral" | "danger";
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      hitSlop={8}
      style={({ pressed }) => [pressed && styles.pressed]}
    >
      <Text
        style={[
          styles.lienActionTexte,
          tone === "danger" && { color: Status.error },
          disabled && { color: Ink[300] },
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

/**
 * Une fiche d'un AUTRE membre qui me vise. En attente : accepter ou refuser.
 * Acceptée : je vois les Jëfs faits en mon nom, et je peux me détacher.
 */
function PorteurCard({
  fiche,
  busy,
  onAccept,
  onRefuse,
  onDetach,
}: {
  fiche: TutellePortee;
  busy: string | null;
  onAccept: () => void;
  onRefuse: () => void;
  onDetach: () => void;
}) {
  const relation = fiche.relation?.trim();
  return (
    <Card style={styles.porteur}>
      <View style={styles.porteurTete}>
        <Avatar uri={fiche.tutor_avatar_url} name={fiche.tutor_name} size={40} />
        <View style={styles.porteurIdentite}>
          <Text style={styles.porteurNom} numberOfLines={1}>
            {fiche.tutor_name}
          </Text>
          <Text style={styles.porteurTexte}>
            vous porte sous le nom de {nomDe(fiche)}
            {relation ? ` (${relation})` : ""}
          </Text>
        </View>
      </View>

      {fiche.link_status === "pending" ? (
        <>
          <Text style={styles.porteurAide}>
            En acceptant, vous verrez les Jëfs faits en votre nom — ceux d&apos;avant
            compris — et cette personne verra votre numéro et votre photo.
          </Text>
          <View style={styles.porteurActions}>
            <Button
              label="Refuser"
              variant="secondary"
              size="md"
              onPress={onRefuse}
              loading={busy === `refuser-${fiche.id}`}
              style={styles.action}
            />
            <Button
              label="Accepter"
              size="md"
              onPress={onAccept}
              loading={busy === `accepter-${fiche.id}`}
              style={styles.actionWide}
            />
          </View>
        </>
      ) : (
        <View style={styles.lien}>
          <Badge label="Lié" tone="active" />
          <Text style={styles.lienTexte} numberOfLines={2}>
            Vous voyez les Jëfs faits en votre nom.
          </Text>
          <LienAction
            label="Me détacher"
            onPress={onDetach}
            disabled={busy === `detacher-${fiche.id}`}
            tone="danger"
          />
        </View>
      )}
    </Card>
  );
}

/**
 * Demander le rattachement : un numéro, rien d'autre.
 *
 * Pas d'annuaire, pas de recherche par nom. Le serveur répond ce qu'il sait
 * (« aucun membre actif n'utilise ce numéro », « c'est votre propre
 * numéro »…) et l'erreur s'affiche SOUS le champ, là où on corrige.
 */
function RattachementSheet({
  tutelle,
  onClose,
  onSent,
}: {
  tutelle: Tutelle | null;
  onClose: () => void;
  onSent: (saved: Tutelle) => void;
}) {
  const [phone, setPhone] = useState("");
  const [error, setError] = useState<string | undefined>();
  const [sending, setSending] = useState(false);

  const submit = useCallback(async () => {
    if (!tutelle) return;
    const numero = phone.trim();
    if (!numero) {
      setError("Saisissez le numéro de téléphone du proche.");
      return;
    }
    setSending(true);
    setError(undefined);
    try {
      onSent(await ContentService.rattacherTutelle(tutelle.id, numero));
    } catch (e) {
      setError(messageApi(e, "La demande n'a pas pu être envoyée."));
    } finally {
      setSending(false);
    }
  }, [onSent, phone, tutelle]);

  return (
    <Modal
      visible={tutelle !== null}
      transparent
      animationType="slide"
      onRequestClose={onClose}
      statusBarTranslucent
      navigationBarTranslucent
    >
      <KeyboardAvoidingView
        style={styles.sheetShell}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <Pressable style={styles.backdrop} accessibilityLabel="Fermer" onPress={onClose} />
        <ScrollView
          style={styles.sheetScroll}
          contentContainerStyle={styles.sheet}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          bounces={false}
        >
          <View style={styles.grabber} />
          <Text style={styles.sheetTitle}>
            Rattacher {tutelle ? nomDe(tutelle) : ""} à son compte
          </Text>
          <Text style={styles.lead}>
            Saisissez le numéro avec lequel ce proche se connecte à Yessal Gui.
            Ce proche recevra une demande à accepter.
          </Text>

          <Input
            label="Numéro de téléphone"
            placeholder="77 000 00 00 ou +33 6 12 34 56 78"
            value={phone}
            onChangeText={(v) => {
              setPhone(v);
              setError(undefined);
            }}
            keyboardType="phone-pad"
            autoComplete="tel"
            returnKeyType="send"
            onSubmitEditing={submit}
            error={error}
          />

          <View style={styles.sheetActions}>
            <Button label="Annuler" variant="secondary" onPress={onClose} style={styles.action} />
            <Button
              label="Envoyer la demande"
              onPress={submit}
              loading={sending}
              style={styles.actionWide}
            />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

/**
 * La feuille sert les DEUX gestes — ajouter et corriger.
 *
 * Un second composant aurait dupliqué trois champs, une validation et un
 * appel réseau pour ne changer qu'un verbe. La différence tient dans
 * `tutelle` : absente, on crée ; présente, on corrige celle-là.
 */
function TutelleSheet({
  visible,
  tutelle,
  onClose,
  onCreated,
  onUpdated,
}: {
  visible: boolean;
  tutelle: Tutelle | null;
  onClose: () => void;
  onCreated: (created: Tutelle) => void;
  onUpdated: (saved: Tutelle) => void;
}) {
  /*
    ⚠ LES CHAMPS SONT INITIALISÉS, PAS SYNCHRONISÉS.

    Un premier jet les recopiait depuis `tutelle` dans un `useEffect`. Le React
    Compiler le refuse (`react-hooks/set-state-in-effect`) — et il a raison :
    remplir un formulaire n'est pas synchroniser deux états, c'est le monter
    avec une valeur de départ. Le parent remonte donc la feuille par sa `key`
    quand on passe d'une tutelle à une autre, et l'état repart de zéro sans
    qu'aucun effet n'ait à courir après lui.

    C'est la troisième fois que ce piège se présente sur ce dépôt ; la réponse
    est chaque fois la même — sortir le `setState` de l'effet, pas le
    contourner.
  */
  const [firstName, setFirstName] = useState(tutelle?.first_name ?? "");
  const [lastName, setLastName] = useState(tutelle?.last_name ?? "");
  const [relation, setRelation] = useState(tutelle?.relation ?? "");
  const [saving, setSaving] = useState(false);

  const submit = useCallback(async () => {
    const first_name = firstName.trim();
    const last_name = lastName.trim();
    const link = relation.trim();

    if (!first_name || !last_name || !link) {
      Alert.alert("Champs requis", "Le prénom, le nom et le lien de parenté sont obligatoires.");
      return;
    }

    setSaving(true);
    try {
      if (tutelle) {
        const saved = await ContentService.updateTutelle(tutelle.id, {
          first_name,
          last_name,
          relation: link,
        });
        onUpdated(saved);
      } else {
        const created = await ContentService.createTutelle({
          first_name,
          last_name,
          relation: link,
        });
        setFirstName("");
        setLastName("");
        setRelation("");
        onCreated(created);
      }
    } catch (error) {
      Alert.alert(
        tutelle ? "Correction impossible" : "Enregistrement impossible",
        error instanceof Error ? error.message : "La fiche n'a pas pu être enregistrée.",
      );
    } finally {
      setSaving(false);
    }
  }, [firstName, lastName, onCreated, onUpdated, relation, tutelle]);

  /*
    ═══════════════════════════════════════════════════════════════════════════
     🔴 LE CLAVIER RECOUVRAIT LA FEUILLE
    ═══════════════════════════════════════════════════════════════════════════

    La feuille était une pile figée — `backdrop` en `flex: 1`, puis le panneau
    collé en bas. Rien n'écoutait le clavier : à l'ouverture, il se posait
    PAR-DESSUS, masquant « Lien de parenté » et les deux boutons. On saisissait
    à l'aveugle, et « Enregistrer » n'était atteignable qu'en refermant le
    clavier — ce que rien n'indiquait.

    ⚠ `android:windowSoftInputMode="adjustResize"` est bien posé au manifeste,
    et il ne suffit PAS : l'application tourne en `edge-to-edge`
    (`android/gradle.properties`), où la fenêtre ne se redimensionne plus. Une
    `Modal` React Native ouvre par ailleurs sa PROPRE fenêtre, qui n'hérite de
    rien. Il faut donc écouter le clavier explicitement — c'est le travail de
    `KeyboardAvoidingView`, et c'est la raison pour laquelle il enveloppe la
    pile entière et non le seul panneau : en `height`, il rétrécit le
    conteneur, le `backdrop` en `flex: 1` absorbe la différence, et la feuille
    remonte d'autant.

    Le `ScrollView` est la ceinture : sur un petit écran en paysage, la feuille
    remontée peut rester plus haute que la place restante. On peut alors
    l'atteindre au doigt plutôt que de se retrouver bloqué.

    `statusBarTranslucent` et `navigationBarTranslucent` : sans eux, la fenêtre
    de la `Modal` s'arrête aux barres système et la feuille remontée laisse une
    bande opaque sous elle.
  */
  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
      statusBarTranslucent
      navigationBarTranslucent
    >
      <KeyboardAvoidingView
        style={styles.sheetShell}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <Pressable style={styles.backdrop} accessibilityLabel="Fermer" onPress={onClose} />
        <ScrollView
          style={styles.sheetScroll}
          contentContainerStyle={styles.sheet}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          bounces={false}
        >
          <View style={styles.grabber} />
          <Text style={styles.sheetTitle}>
            {tutelle ? "Corriger la fiche" : "Ajouter un proche"}
          </Text>

          <Input
            label="Prénom"
            placeholder="Souleymane"
            value={firstName}
            onChangeText={setFirstName}
            autoCapitalize="words"
            returnKeyType="next"
          />
          <Input
            label="Nom"
            placeholder="Diop"
            value={lastName}
            onChangeText={setLastName}
            autoCapitalize="words"
            returnKeyType="next"
          />
          <Input
            label="Lien de parenté"
            placeholder="Mère, fils, petit-neveu maternel…"
            value={relation}
            onChangeText={setRelation}
            autoCapitalize="sentences"
            returnKeyType="done"
            onSubmitEditing={submit}
          />

          <View style={styles.sheetActions}>
            <Button label="Annuler" variant="secondary" onPress={onClose} style={styles.action} />
            <Button
              label={tutelle ? "Corriger" : "Enregistrer"}
              onPress={submit}
              loading={saving}
              style={styles.actionWide}
            />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Surface.default },
  scroll: {
    paddingHorizontal: GUTTER,
    paddingTop: Space.sm,
    paddingBottom: Space.huge,
    gap: Space.lg,
  },
  lead: { ...Type.body, color: Ink[500] },
  list: { gap: Space.md },
  entry: { gap: Space.xs },

  section: { gap: Space.md },
  sectionTitle: { ...Type.label, color: Ink[500], textTransform: "uppercase" },

  lien: { flexDirection: "row", alignItems: "center", gap: Space.sm },
  lienTexte: { ...Type.label, color: Ink[500], flex: 1 },
  lienActionTexte: { ...UIType.chipLabel, color: Violet[700] },
  lienBouton: {
    flexDirection: "row",
    alignItems: "center",
    gap: Space.xs,
    alignSelf: "flex-start",
    paddingVertical: Space.xs,
  },
  lienBoutonTexte: { ...UIType.chipLabel, color: Violet[700] },

  porteur: { gap: Space.md },
  porteurTete: { flexDirection: "row", alignItems: "center", gap: Space.md },
  porteurIdentite: { flex: 1, gap: 2 },
  porteurNom: { ...UIType.personName, color: Ink[900] },
  porteurTexte: { ...Type.label, color: Ink[500] },
  porteurAide: { ...Type.body, color: Ink[500] },
  porteurActions: { flexDirection: "row", gap: Space.md },

  actions: { flexDirection: "row", alignItems: "center", gap: Space.sm },
  iconAction: {
    width: HIT,
    height: HIT,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 999,
  },
  donate: {
    flexDirection: "row",
    alignItems: "center",
    gap: Space.sm,
    alignSelf: "flex-start",
    paddingHorizontal: Space.md,
    paddingVertical: Space.sm,
    borderRadius: Radius.chip,
    backgroundColor: Violet[100],
  },
  donateText: { ...UIType.chipLabel, color: Violet[900] },
  pressed: { opacity: 0.72 },

  /** La pile entière : c'est elle que le clavier rétrécit. */
  sheetShell: { flex: 1, justifyContent: "flex-end" },
  backdrop: { flex: 1, backgroundColor: "rgba(25,11,61,0.32)" },
  /**
   * ⚠ `flexGrow: 0` est ce qui garde la feuille COLLÉE EN BAS.
   *
   * Un `ScrollView` dans une colonne prend par défaut toute la place restante :
   * sans cette ligne, le panneau s'étirerait sur tout l'écran et le voile
   * disparaîtrait. `maxHeight` est l'autre moitié — au-delà, on défile, ce qui
   * n'arrive qu'en paysage ou sur un très petit écran.
   */
  sheetScroll: {
    flexGrow: 0,
    maxHeight: "92%",
    /* L'habillage reste sur le ScrollView lui-même : posé sur le conteneur de
       contenu, l'ombre serait rognée par le découpage du défilement. */
    backgroundColor: Surface.default,
    borderTopLeftRadius: Radius.card + 4,
    borderTopRightRadius: Radius.card + 4,
    ...continuous,
    boxShadow: Shadow.sheet,
  },
  sheet: {
    paddingHorizontal: GUTTER,
    paddingTop: Space.md,
    paddingBottom: Space.xxxl,
    gap: Space.md,
  },
  grabber: {
    alignSelf: "center",
    width: 36,
    height: 4,
    borderRadius: Radius.chip,
    backgroundColor: Ink[100],
  },
  sheetTitle: { ...Type.cardTitle, color: Ink[900] },
  sheetActions: { flexDirection: "row", gap: Space.md, marginTop: Space.sm },
  action: { flex: 1 },
  actionWide: { flex: 1.4 },
});
