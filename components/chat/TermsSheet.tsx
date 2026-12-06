/**
 * TermsSheet — accepter les conditions d'utilisation avant d'écrire.
 *
 * Exigé par Apple (1.2) : un membre accepte des règles de conduite avant de
 * publier quoi que ce soit. Le serveur refuse l'envoi d'un message ou la
 * création d'un salon tant qu'elles ne sont pas acceptées
 * (403 `code: "terms_required"`) ; l'écran appelant ouvre alors cette feuille.
 *
 * « J'accepte » enregistre l'acceptation (`POST profile/accept-terms/`), pose
 * la date sur l'utilisateur du store, puis rend la main à l'appelant
 * (`onAccepted`) qui RENVOIE ce qui attendait : le texte saisi n'est jamais
 * perdu. « Plus tard » ferme sans rien envoyer — le message reste dans le fil,
 * marqué non envoyé, avec son « Réessayer ».
 */
import { useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { Button } from "@/components/ui/Button";
import { estPanneReseau, messageApi } from "@/lib/api";
import { NBSP } from "@/lib/format";
import { ouvrirConditions } from "@/lib/legal";
import { ProfileService } from "@/lib/profile.service";
import { useAuthStore } from "@/store/auth.store";
import { Border, GUTTER, HIT, Ink, Radius, Space, Status, Surface, Type, Violet } from "@/theme";

const REGLES = [
  "Respectez chaque membre du Kourel, dans les salons comme en tête-à-tête.",
  "Insultes, propos haineux, menaces, contenus sexuels et arnaques sont interdits.",
  "Un message vous dérange ? Appuyez longtemps dessus pour le signaler, ou bloquez son auteur.",
  `L'administration traite chaque signalement sous 24${NBSP}heures.`,
];

interface TermsSheetProps {
  visible: boolean;
  bottomInset: number;
  /** Appelé après l'acceptation enregistrée : renvoyer ce qui attendait. */
  onAccepted: () => void;
  /** « Plus tard » : fermer sans rien envoyer. */
  onLater: () => void;
}

export function TermsSheet({ visible, bottomInset, onAccepted, onLater }: TermsSheetProps) {
  const setUser = useAuthStore((s) => s.setUser);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function accepter() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const { terms_accepted_at } = await ProfileService.acceptTerms();
      const user = useAuthStore.getState().user;
      if (user) setUser({ ...user, terms_accepted_at: terms_accepted_at ?? new Date().toISOString() });
      onAccepted();
    } catch (erreur) {
      setError(
        estPanneReseau(erreur)
          ? "Vérifiez votre connexion internet, puis réessayez."
          : messageApi(erreur, "Votre accord n'a pas pu être enregistré."),
      );
    } finally {
      setBusy(false);
    }
  }

  function plusTard() {
    if (busy) return;
    setError(null);
    onLater();
  }

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={plusTard} statusBarTranslucent>
      <Pressable style={styles.scrim} onPress={plusTard} accessibilityLabel="Fermer" />
      <View style={[styles.sheet, { paddingBottom: Math.max(bottomInset, Space.lg) }]}>
        <View style={styles.grip} />
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
          <Text style={styles.title}>{"Conditions d'utilisation"}</Text>
          <Text style={styles.body}>Pour écrire dans la messagerie, acceptez d&apos;abord ces règles.</Text>

          <View style={styles.rules}>
            {REGLES.map((regle) => (
              <View key={regle} style={styles.rule}>
                <View style={styles.puce} />
                <Text style={styles.ruleText}>{regle}</Text>
              </View>
            ))}
          </View>

          <Pressable
            onPress={() => void ouvrirConditions()}
            accessibilityRole="link"
            hitSlop={Space.xs}
            style={styles.linkZone}
          >
            <Text style={styles.link}>Lire les conditions complètes</Text>
          </Pressable>

          {error ? (
            <Text style={styles.error} selectable>
              {error}
            </Text>
          ) : null}

          <View style={styles.actions}>
            <Button label="J'accepte" onPress={accepter} loading={busy} disabled={busy} />
            <Button label="Plus tard" variant="ghost" onPress={plusTard} disabled={busy} />
          </View>
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  scrim: { ...StyleSheet.absoluteFill, backgroundColor: "rgba(16,10,32,0.45)" },
  sheet: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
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
  content: { gap: Space.md, paddingBottom: Space.sm },
  title: { ...Type.cardTitle, color: Violet[900] },
  body: { ...Type.body, color: Ink[500] },
  rules: { gap: Space.sm },
  rule: { flexDirection: "row", alignItems: "flex-start", gap: Space.sm },
  puce: { width: 5, height: 5, borderRadius: 3, backgroundColor: Ink[300], marginTop: 9 },
  ruleText: { ...Type.body, color: Ink[900], flex: 1 },
  linkZone: { minHeight: HIT, justifyContent: "center", alignSelf: "flex-start" },
  link: { ...Type.label, color: Violet[700] },
  error: { ...Type.label, color: Status.error },
  actions: { gap: Space.sm },
});
