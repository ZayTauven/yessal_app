/**
 * app/(app)/profile/delete-account.tsx — supprimer son compte.
 *
 * Exigé par Apple (5.1.1(v)) et par Google Play : la suppression doit pouvoir
 * se LANCER depuis l'application, pas par un courriel au support.
 *
 * ── Ce que « supprimer » veut dire ici ─────────────────────────────────────
 *
 * Une ANONYMISATION côté serveur (`POST /profile/delete/`) : nom, téléphone,
 * e-mail, photo, fiche, pièces d'identité et proches enregistrés sont effacés,
 * la connexion devient impossible. Les Jëfs, eux, restent au registre du
 * Kourel sous « Membre supprimé » : ce sont des écritures d'argent, le
 * registre ne se réécrit pas. L'écran le dit AVANT, avec les chiffres réels du
 * membre (`GET /profile/delete/`), et non en phrase générale.
 *
 * ── Le refus du serveur est une réponse, pas une panne ─────────────────────
 *
 * `can_delete` à faux (dernier administrateur, par exemple) : on affiche
 * `blocking_reason` et AUCUN formulaire. Un bouton qui mène à un 409 certain
 * ferait saisir un mot de passe pour rien.
 *
 * Les messages `error` du serveur (400, 409) sont rédigés pour le membre : ils
 * s'affichent tels quels (`messageApi`), jamais remplacés par une phrase
 * générique.
 *
 * ── Après le 200 ───────────────────────────────────────────────────────────
 *
 * Tous les jetons sont révoqués côté serveur. On ferme la session locale par
 * le MÊME chemin que la déconnexion (`useAuthStore.logout` : jetons du
 * stockage sécurisé, canaux temps réel, store), puis retour à la connexion.
 */
import { useCallback, useEffect, useState } from "react";
import { Alert, ScrollView, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";

import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ErrorState } from "@/components/ui/EmptyState";
import { Input } from "@/components/ui/Input";
import { ScreenHeader } from "@/components/ui/ScreenHeader";
import { Skeleton } from "@/components/ui/Skeleton";
import { ApiError, estPanneReseau, messageApi } from "@/lib/api";
import { formatFCFA, formatNumber, NBSP } from "@/lib/format";
import { ProfileService } from "@/lib/profile.service";
import { useAuthStore } from "@/store/auth.store";
import type { AccountDeletionPreview } from "@/types/profile.types";
import {
  Font,
  GUTTER,
  Ink,
  Radius,
  Space,
  Status,
  Surface,
  Type,
  Violet,
  montant,
} from "@/theme";

const MESSAGE_SUPPRIME = "Votre compte a été supprimé.";
/* La coupure a pu survenir APRÈS la suppression : on ne sait pas. Affirmer
   « votre compte n'a pas été supprimé » ferait recommencer quelqu'un dont le
   compte n'existe plus, et l'écran redemanderait un mot de passe désormais
   refusé. */
const MESSAGE_RESEAU =
  `Nous n'avons pas pu confirmer la suppression. Vérifiez votre connexion, puis reconnectez-vous${NBSP}: si la connexion est refusée, votre compte a bien été supprimé.`;

type Chargement =
  | { status: "loading" }
  | { status: "failed"; message: string }
  | { status: "ready"; preview: AccountDeletionPreview };

async function chargerApercu(): Promise<Chargement> {
  try {
    return { status: "ready", preview: await ProfileService.getDeletionPreview() };
  } catch (erreur) {
    return {
      status: "failed",
      message: estPanneReseau(erreur)
        ? "Vérifiez votre connexion internet et réessayez."
        : messageApi(erreur, "Les informations de votre compte n'ont pas pu être chargées."),
    };
  }
}

/** « 1 Jëf », « 3 Jëfs ». */
function pluriel(n: number, singulier: string, plurielForme: string): string {
  return `${formatNumber(n)}${NBSP}${n > 1 ? plurielForme : singulier}`;
}

export default function DeleteAccountScreen() {
  const router = useRouter();
  const logout = useAuthStore((s) => s.logout);

  const [etat, setEtat] = useState<Chargement>({ status: "loading" });
  const [motDePasse, setMotDePasse] = useState("");
  const [erreurChamp, setErreurChamp] = useState<string | undefined>();
  const [envoi, setEnvoi] = useState(false);

  useEffect(() => {
    let actif = true;
    chargerApercu().then((suivant) => {
      if (actif) setEtat(suivant);
    });
    return () => {
      actif = false;
    };
  }, []);

  const recharger = useCallback(() => {
    setEtat({ status: "loading" });
    chargerApercu().then(setEtat);
  }, []);

  const supprimer = useCallback(async () => {
    setEnvoi(true);
    setErreurChamp(undefined);
    try {
      const resultat = await ProfileService.deleteMyAccount(motDePasse);
      /* Les jetons ne valent plus rien : la session locale tombe tout de suite. */
      await logout();
      router.replace("/login");
      Alert.alert("Compte supprimé", resultat?.detail || MESSAGE_SUPPRIME);
    } catch (erreur) {
      setEnvoi(false);
      if (estPanneReseau(erreur)) {
        Alert.alert("Suppression non confirmée", MESSAGE_RESEAU);
        return;
      }
      const message = messageApi(erreur, "Votre compte n'a pas pu être supprimé.");
      if (erreur instanceof ApiError && erreur.status === 400) {
        /* Mot de passe absent ou faux : sous le champ, là où l'on regarde. */
        setErreurChamp(message);
        return;
      }
      if (erreur instanceof ApiError && erreur.status === 409) {
        /* Refus métier apparu entre l'ouverture et l'envoi : on recharge pour
           que l'écran montre la raison à la place du formulaire. */
        Alert.alert("Suppression impossible", message);
        recharger();
        return;
      }
      Alert.alert("Suppression impossible", message);
    }
  }, [motDePasse, logout, router, recharger]);

  const confirmer = useCallback(() => {
    if (!motDePasse) {
      setErreurChamp("Saisissez votre mot de passe.");
      return;
    }
    Alert.alert(
      `Supprimer votre compte${NBSP}?`,
      "Cette action est définitive. Vos informations seront effacées et vous serez déconnecté.",
      [
        { text: "Annuler", style: "cancel" },
        { text: "Supprimer", style: "destructive", onPress: () => void supprimer() },
      ],
    );
  }, [motDePasse, supprimer]);

  return (
    <SafeAreaView style={styles.screen} edges={["top", "bottom"]}>
      <ScreenHeader
        title="Supprimer mon compte"
        onBack={() => (router.canGoBack() ? router.back() : router.replace("/profile/settings"))}
      />

      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {etat.status === "loading" ? (
          <View style={styles.loading}>
            <Skeleton width="90%" height={14} />
            <Skeleton width="100%" height={150} radius={Radius.card} />
            <Skeleton width="100%" height={90} radius={Radius.card} />
          </View>
        ) : null}

        {etat.status === "failed" ? (
          <ErrorState title="Chargement impossible" body={etat.message} onRetry={recharger} />
        ) : null}

        {etat.status === "ready" && !etat.preview.can_delete ? (
          <Card>
            <Text style={styles.cardTitle}>Suppression impossible pour le moment</Text>
            <Text style={styles.body}>
              {etat.preview.blocking_reason ?? "Votre compte ne peut pas être supprimé pour le moment."}
            </Text>
          </Card>
        ) : null}

        {etat.status === "ready" && etat.preview.can_delete ? (
          <>
            <Text style={styles.lead}>
              La suppression est définitive. Elle ne peut pas être annulée, et vous ne pourrez
              plus vous connecter avec ce compte.
            </Text>

            <Card>
              <Text style={styles.cardTitle}>Ce qui sera effacé</Text>
              <Ligne>Votre nom, votre téléphone, votre adresse e-mail et votre photo.</Ligne>
              <Ligne>{"Votre fiche et vos pièces d'identité."}</Ligne>
              {etat.preview.tutelles_count > 0 ? (
                <Ligne>
                  {`Vos proches enregistrés${NBSP}: ${pluriel(etat.preview.tutelles_count, "proche", "proches")}.`}
                </Ligne>
              ) : null}
              <Ligne>
                Votre nom sur les annonces de vos Jëfs et dans les notifications des autres membres.
              </Ligne>
              {etat.preview.roles_lost.length > 0 ? (
                <Ligne>
                  {`${etat.preview.roles_lost.length > 1 ? "Vos rôles" : "Votre rôle"}${NBSP}: ${etat.preview.roles_lost.join(", ")}.`}
                </Ligne>
              ) : null}
              {etat.preview.cash_requests_count > 0 ? (
                <Ligne>
                  {etat.preview.cash_requests_count > 1
                    ? `Vos ${formatNumber(etat.preview.cash_requests_count)} demandes de collecte en espèces encore ouvertes seront annulées.`
                    : "Votre demande de collecte en espèces encore ouverte sera annulée."}
                </Ligne>
              ) : null}
            </Card>

            <Card>
              <Text style={styles.cardTitle}>Ce qui reste</Text>
              {etat.preview.jefs_count > 0 ? (
                <Text style={styles.body}>
                  {etat.preview.jefs_count === 1 ? "Votre Jëf de " : `Vos ${pluriel(etat.preview.jefs_count, "Jëf", "Jëfs")}, `}
                  <Text style={styles.montant}>{formatFCFA(etat.preview.jefs_total)}</Text>
                  {etat.preview.jefs_count === 1
                    ? ` reste au registre du Kourel au nom de «${NBSP}Membre supprimé${NBSP}».`
                    : `, restent au registre du Kourel au nom de «${NBSP}Membre supprimé${NBSP}».`}
                </Text>
              ) : (
                <Text style={styles.body}>
                  {`Aucun Jëf n'est enregistré à votre nom${NBSP}: rien ne reste au registre du Kourel.`}
                </Text>
              )}
              <Text style={[styles.body, styles.suite]}>
                {`Vos messages, photos et fichiers envoyés dans les discussions restent, sous «${NBSP}Membre supprimé${NBSP}».`}
              </Text>
              {etat.preview.deposits_signed_count > 0 ? (
                <Text style={[styles.body, styles.suite]}>
                  {etat.preview.deposits_signed_count > 1
                    ? `Votre nom reste sur les ${formatNumber(etat.preview.deposits_signed_count)} bordereaux de remise que vous avez signés, pièces comptables du Kourel.`
                    : "Votre nom reste sur le bordereau de remise que vous avez signé, pièce comptable du Kourel."}
                </Text>
              ) : null}
            </Card>

            <Input
              label="Votre mot de passe"
              value={motDePasse}
              onChangeText={(texte) => {
                setMotDePasse(texte);
                if (erreurChamp) setErreurChamp(undefined);
              }}
              isPassword
              autoCapitalize="none"
              autoComplete="current-password"
              hint={erreurChamp ? undefined : "Pour confirmer que c'est bien vous."}
              error={erreurChamp}
              editable={!envoi}
            />

            <Button
              label="Supprimer définitivement mon compte"
              variant="danger"
              onPress={confirmer}
              loading={envoi}
              disabled={envoi}
            />
          </>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

function Ligne({ children }: { children: React.ReactNode }) {
  return (
    <View style={styles.ligne}>
      <View style={styles.puce} />
      <Text style={[styles.body, styles.ligneTexte]}>{children}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Surface.default },
  content: {
    paddingHorizontal: GUTTER,
    paddingTop: Space.lg,
    paddingBottom: Space.xxl,
    gap: Space.lg,
  },
  loading: { gap: Space.md },
  lead: { ...Type.body, color: Status.error, fontFamily: Font.medium },
  cardTitle: { ...Type.cardTitle, color: Violet[900], marginBottom: Space.sm },
  body: { ...Type.body, color: Ink[500] },
  montant: { fontFamily: Font.bold, color: montant },
  suite: { marginTop: Space.sm },
  ligne: { flexDirection: "row", alignItems: "flex-start", gap: Space.sm, marginTop: Space.xs },
  puce: {
    width: 5,
    height: 5,
    borderRadius: 3,
    backgroundColor: Ink[300],
    marginTop: 8,
  },
  ligneTexte: { flex: 1 },
});
