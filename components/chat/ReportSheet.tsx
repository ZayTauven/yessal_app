/**
 * ReportSheet — signaler un message à l'administration.
 *
 * Exigé par Apple (1.2) et Google Play. Ouvert depuis l'appui long sur une
 * bulle (`MessageActions` → « Signaler »), jamais sur ses propres messages,
 * les messages système, les cartes de Jëf ou les messages supprimés.
 *
 * Deux temps dans la même feuille :
 *   1. le motif (choix unique, grandes cibles) et un commentaire facultatif ;
 *   2. la réponse du serveur (`detail`, « déjà signalé » compris), puis la
 *      possibilité de bloquer l'auteur SANS quitter la feuille.
 *
 * Tout se dit DANS la feuille, jamais en `Alert` : sur iOS, une alerte ouverte
 * pendant la fermeture d'une modale peut ne jamais paraître.
 *
 * Un refus (400, 429) ou une coupure s'affiche sous le bouton, motif et
 * commentaire conservés : on corrige et on renvoie sans tout ressaisir.
 *
 * Pendant un appel (envoi ou blocage), la feuille ne se ferme pas — ni par le
 * fond, ni par le retour Android : la réponse ne doit pas se perdre.
 */
import { useState } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { estPanneReseau, messageApi } from "@/lib/api";
import { EFFET_BLOCAGE, prenom } from "@/lib/blocage";
import { NBSP } from "@/lib/format";
import { ModerationService, REPORT_COMMENT_MAX, REPORT_REASONS } from "@/lib/moderation.service";
import { useBlocksStore } from "@/store/blocks.store";
import type { Message } from "@/types/content.types";
import type { ReportReason } from "@/types/moderation.types";
import { Border, Font, GUTTER, HIT, Ink, Radius, Space, Status, Surface, Type, UIType, Violet, passThrough } from "@/theme";

const RESEAU = "Vérifiez votre connexion internet, puis réessayez.";

interface ReportSheetProps {
  /** Le message à signaler ; `null` ferme la feuille. */
  message: Message | null;
  /** Faux pour un administrateur ou un membre déjà bloqué : on ne propose pas de bloquer. */
  canBlock: boolean;
  bottomInset: number;
  onClose: () => void;
  /** Appelé après un blocage réussi depuis la feuille — l'écran recharge son fil. */
  onBlocked: () => void;
}

export function ReportSheet({ message, canBlock, bottomInset, onClose, onBlocked }: ReportSheetProps) {
  /* Un appel en cours (envoi ou blocage) : la fermeture est ignorée. */
  const [busy, setBusy] = useState(false);
  const fermer = () => {
    if (!busy) onClose();
  };

  return (
    <Modal visible={!!message} transparent animationType="slide" onRequestClose={fermer} statusBarTranslucent>
      <Pressable style={styles.scrim} onPress={fermer} accessibilityLabel="Fermer" />
      {/* Remonté à chaque message : le motif d'un signalement précédent ne se
          retrouve jamais coché sur le suivant. */}
      {message ? (
        <Contenu
          key={message.id}
          message={message}
          canBlock={canBlock}
          bottomInset={bottomInset}
          busy={busy}
          setBusy={setBusy}
          onClose={fermer}
          onBlocked={onBlocked}
        />
      ) : null}
    </Modal>
  );
}

function Contenu({
  message,
  canBlock,
  bottomInset,
  busy,
  setBusy,
  onClose,
  onBlocked,
}: Omit<ReportSheetProps, "message"> & {
  message: Message;
  busy: boolean;
  setBusy: (busy: boolean) => void;
}) {
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [comment, setComment] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  /* Le blocage, dans la feuille : son erreur et sa confirmation. */
  const [blockError, setBlockError] = useState<string | null>(null);
  const [blocked, setBlocked] = useState(false);

  const auteur = message.sender?.name || "ce membre";
  const court = prenom(message.sender?.name);

  async function envoyer() {
    if (!reason || busy) return;
    setBusy(true);
    setError(null);
    try {
      const result = await ModerationService.reportMessage(message.id, { reason, comment });
      setDone(result?.detail || "Votre signalement a été transmis à l'administration.");
    } catch (erreur) {
      setError(estPanneReseau(erreur) ? RESEAU : messageApi(erreur, "Le signalement n'a pas pu être envoyé."));
    } finally {
      setBusy(false);
    }
  }

  async function bloquerAuteur() {
    const sender = message.sender;
    if (!sender || busy) return;
    setBusy(true);
    setBlockError(null);
    try {
      await useBlocksStore.getState().block(sender.id);
      setBlocked(true);
      onBlocked();
    } catch (erreur) {
      setBlockError(estPanneReseau(erreur) ? RESEAU : messageApi(erreur, "Le blocage n'a pas été enregistré."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <KeyboardAvoidingView behavior="padding" style={[styles.avoider, passThrough]}>
      <View style={[styles.sheet, { paddingBottom: Math.max(bottomInset, Space.lg) }]}>
        <View style={styles.grip} />

        {done ? (
          <View style={styles.done}>
            <Text style={styles.title}>Signalement envoyé</Text>
            <Text style={styles.body}>{done}</Text>

            {blocked ? (
              <Text style={[styles.subtitle, styles.blockTitle]}>{`${court} est bloqué.`}</Text>
            ) : canBlock && message.sender ? (
              <>
                <Text style={[styles.subtitle, styles.blockTitle]}>{`Bloquer aussi ${auteur}${NBSP}?`}</Text>
                <Text style={styles.body}>{EFFET_BLOCAGE}</Text>
              </>
            ) : null}

            <View style={styles.actions}>
              <Button label="Terminer" onPress={onClose} disabled={busy} />
              {canBlock && message.sender && !blocked ? (
                <Button
                  label={`Bloquer ${court}`}
                  variant="outline"
                  onPress={bloquerAuteur}
                  loading={busy}
                  disabled={busy}
                />
              ) : null}
              {blockError ? (
                <Text style={styles.error} selectable>
                  {blockError}
                </Text>
              ) : null}
            </View>
          </View>
        ) : (
          <ScrollView
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.form}
          >
            <Text style={styles.title}>Signaler ce message</Text>
            <Text style={styles.body}>
              {"Votre nom n'est montré qu'à l'administration. L'auteur du message n'est pas prévenu."}
            </Text>
            {message.message_type === "text" && message.content ? (
              <Text style={styles.excerpt} numberOfLines={2}>
                {`${auteur}${NBSP}: ${message.content}`}
              </Text>
            ) : (
              <Text style={styles.excerpt}>{`Message de ${auteur}`}</Text>
            )}

            <Text style={styles.subtitle}>Pourquoi ce message pose-t-il problème{NBSP}?</Text>
            <View accessibilityRole="radiogroup">
              {REPORT_REASONS.map((r) => {
                const choisi = reason === r.value;
                return (
                  <Pressable
                    key={r.value}
                    onPress={() => {
                      setReason(r.value);
                      setError(null);
                    }}
                    disabled={busy}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: choisi }}
                    accessibilityLabel={r.label}
                    style={({ pressed }) => [styles.reason, pressed && styles.reasonPressed]}
                  >
                    <View style={[styles.radio, choisi && styles.radioOn]}>
                      {choisi ? <View style={styles.radioDot} /> : null}
                    </View>
                    <Text style={[styles.reasonLabel, choisi && styles.reasonLabelOn]}>{r.label}</Text>
                  </Pressable>
                );
              })}
            </View>

            <Input
              label="Commentaire (facultatif)"
              placeholder="Ce que l'administration doit savoir"
              value={comment}
              onChangeText={setComment}
              maxLength={REPORT_COMMENT_MAX}
              multiline
              editable={!busy}
              hint={`${comment.length}/${REPORT_COMMENT_MAX}`}
              containerStyle={styles.comment}
              style={styles.commentInput}
            />

            <View style={styles.actions}>
              <Button
                label="Envoyer le signalement"
                onPress={envoyer}
                loading={busy}
                disabled={!reason || busy}
              />
              {error ? (
                <Text style={styles.error} selectable>
                  {error}
                </Text>
              ) : !reason ? (
                <Text style={styles.why}>Choisissez un motif pour envoyer.</Text>
              ) : null}
              <Button label="Annuler" variant="ghost" onPress={onClose} disabled={busy} />
            </View>
          </ScrollView>
        )}
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  scrim: { ...StyleSheet.absoluteFill, backgroundColor: "rgba(16,10,32,0.45)" },
  avoider: { flex: 1, justifyContent: "flex-end" },
  sheet: {
    maxHeight: "92%",
    backgroundColor: Surface.default,
    borderTopLeftRadius: Radius.card + 4,
    borderTopRightRadius: Radius.card + 4,
    paddingHorizontal: GUTTER,
    paddingTop: Space.sm,
  },
  grip: {
    alignSelf: "center",
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: Border.strong,
    marginBottom: Space.md,
  },
  form: { gap: Space.sm, paddingBottom: Space.sm },
  done: { gap: Space.sm, paddingBottom: Space.sm },
  title: { ...Type.cardTitle, color: Violet[900] },
  subtitle: { ...UIType.rowTitle, color: Ink[900], marginTop: Space.sm },
  blockTitle: { marginTop: Space.lg },
  excerpt: { ...Type.label, color: Ink[500] },
  body: { ...Type.body, color: Ink[500] },

  reason: {
    flexDirection: "row",
    alignItems: "center",
    gap: Space.md,
    minHeight: HIT + 8,
    paddingHorizontal: Space.xs,
    borderRadius: 12,
  },
  reasonPressed: { backgroundColor: Surface.alt },
  radio: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    borderColor: Ink[300],
    alignItems: "center",
    justifyContent: "center",
  },
  radioOn: { borderColor: Violet[700] },
  radioDot: { width: 12, height: 12, borderRadius: 6, backgroundColor: Violet[700] },
  reasonLabel: { ...Type.body, color: Ink[900], flex: 1 },
  reasonLabelOn: { fontFamily: Font.medium },

  comment: { marginTop: Space.sm, marginBottom: 0 },
  commentInput: { textAlignVertical: "top", paddingVertical: Space.sm },
  error: { ...Type.label, color: Status.error },
  why: { ...Type.label, color: Ink[500], textAlign: "center" },
  actions: { gap: Space.sm, marginTop: Space.md },
});
