/**
 * SalonReports — les signalements d'un salon, traités par ses modérateurs.
 *
 * Décision du Kourel (Q4, 2026-12-06) : les modérateurs d'un salon reçoivent
 * et traitent les signalements de LEUR salon. Ils ne voient jamais qui a
 * signalé (`reporter` est toujours `null`). Les cas graves — la suspension
 * d'un compte — restent à l'administration : le serveur refuse cette action
 * ici, l'écran ne la propose pas.
 *
 * Trois gestes, une confirmation chacun : Android n'affiche que trois boutons
 * par alerte, une alerte « Retirer le message / Retirer l'auteur / Classer /
 * Annuler » en perdrait un sans prévenir. Les gestes sont donc des boutons sur
 * la ligne, et chaque confirmation dit l'effet exact.
 *
 * Un seul traitement à la fois (pas de double appui) ; un refus du serveur
 * s'affiche sous la ligne, tel quel ; la ligne disparaît après succès.
 */
import { useState } from "react";
import { Alert, StyleSheet, Text, View } from "react-native";

import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { estPanneReseau, messageApi } from "@/lib/api";
import { formatIlYa, NBSP } from "@/lib/format";
import { ModerationService } from "@/lib/moderation.service";
import type { ChatMember } from "@/types/content.types";
import type { ChatReport, ChatReportAction } from "@/types/moderation.types";
import { Border, Font, Ink, Radius, Space, Status, Surface, Type, UIType, Violet, continuous } from "@/theme";

interface SalonReportsProps {
  chatId: number;
  chatName: string;
  reports: ChatReport[];
  /** Les membres du salon : un modérateur ou un membre entré par son titre ne se retire pas ici. */
  members: ChatMember[];
  /** Après un traitement réussi : l'écran retire la ligne (et relit les membres si besoin). */
  onResolved: (report: ChatReport, action: ChatReportAction) => void;
}

export function SalonReports({ chatId, chatName, reports, members, onResolved }: SalonReportsProps) {
  const [busyId, setBusyId] = useState<number | null>(null);
  const [errors, setErrors] = useState<Record<number, string>>({});

  if (reports.length === 0) {
    return <Text style={styles.none}>Aucun signalement à traiter.</Text>;
  }

  async function traiter(report: ChatReport, action: ChatReportAction) {
    if (busyId !== null) return;
    setBusyId(report.id);
    setErrors((e) => {
      const next = { ...e };
      delete next[report.id];
      return next;
    });
    try {
      await ModerationService.resolveChatReport(chatId, report.id, action);
      onResolved(report, action);
    } catch (erreur) {
      setErrors((e) => ({
        ...e,
        [report.id]: estPanneReseau(erreur)
          ? "Vérifiez votre connexion internet, puis réessayez."
          : messageApi(erreur, "Ce signalement n'a pas pu être traité."),
      }));
    } finally {
      setBusyId(null);
    }
  }

  function confirmer(report: ChatReport, action: ChatReportAction) {
    const auteur = report.reported_user?.name || "L'auteur";
    const textes: Record<ChatReportAction, { titre: string; corps: string; bouton: string; detruit: boolean }> = {
      delete_message: {
        titre: `Retirer ce message${NBSP}?`,
        corps: `Il sera remplacé par «${NBSP}Message supprimé${NBSP}» pour tous les membres du salon. Le signalement sera clos.`,
        bouton: "Retirer",
        detruit: true,
      },
      remove_from_chat: {
        titre: `Retirer ${auteur} du salon${NBSP}?`,
        corps: `${auteur} ne fera plus partie de «${NBSP}${chatName}${NBSP}» et ne recevra plus ses messages. Le signalement sera clos.`,
        bouton: "Retirer",
        detruit: true,
      },
      dismiss: {
        titre: `Classer ce signalement${NBSP}?`,
        corps: "Le message reste en place et le signalement est clos.",
        bouton: "Classer",
        detruit: false,
      },
    };
    const t = textes[action];
    Alert.alert(t.titre, t.corps, [
      { text: "Annuler", style: "cancel" },
      { text: t.bouton, style: t.detruit ? "destructive" : "default", onPress: () => void traiter(report, action) },
    ]);
  }

  return (
    <View style={styles.list}>
      {reports.map((report) => {
        const auteur = report.reported_user;
        const membre = auteur ? members.find((m) => m.id === auteur.id) : undefined;
        /* Mêmes refus que le serveur : on ne propose pas un geste certain d'échouer. */
        const retirable = !!auteur && !!membre && !membre.is_moderator && !membre.par_audience;
        const messageVivant = !!report.message && !report.message.is_deleted;
        const occupe = busyId === report.id;
        const n = report.reports_on_message || 1;
        const extrait = report.message?.is_deleted
          ? "Message déjà retiré."
          : report.content?.trim()
            ? report.content.trim()
            : report.message?.has_file
              ? "Pièce jointe"
              : "Message sans texte";

        return (
          <View key={report.id} style={styles.card}>
            <View style={styles.head}>
              <Text style={styles.reason}>{report.reason_label}</Text>
              <Text style={styles.date}>{formatIlYa(report.created_at)}</Text>
            </View>

            <Text style={styles.excerpt} numberOfLines={3}>
              {extrait}
            </Text>

            <View style={styles.author}>
              <Avatar uri={auteur?.avatar} name={auteur?.name} size={24} />
              <Text style={styles.meta} numberOfLines={1}>
                {`${auteur?.name ?? "Auteur inconnu"} · signalé par ${n}${NBSP}membre${n > 1 ? "s" : ""}`}
              </Text>
            </View>

            {report.comment?.trim() ? (
              <Text style={styles.comment} numberOfLines={3}>{`«${NBSP}${report.comment.trim()}${NBSP}»`}</Text>
            ) : null}

            <View style={styles.actions}>
              {messageVivant ? (
                <Button
                  label="Retirer le message"
                  variant="outline"
                  size="md"
                  fullWidth={false}
                  onPress={() => confirmer(report, "delete_message")}
                  disabled={busyId !== null}
                  loading={occupe}
                />
              ) : null}
              {retirable ? (
                <Button
                  label="Retirer l'auteur du salon"
                  variant="outline"
                  size="md"
                  fullWidth={false}
                  onPress={() => confirmer(report, "remove_from_chat")}
                  disabled={busyId !== null}
                />
              ) : null}
              <Button
                label="Classer"
                variant="ghost"
                size="md"
                fullWidth={false}
                onPress={() => confirmer(report, "dismiss")}
                disabled={busyId !== null}
              />
            </View>

            {errors[report.id] ? (
              <Text style={styles.error} selectable>
                {errors[report.id]}
              </Text>
            ) : null}
          </View>
        );
      })}
      <Text style={styles.none}>Les cas graves (suspension de compte) restent à l&apos;administration.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: Space.sm },
  none: { ...Type.micro, color: Ink[500], lineHeight: 18 },
  card: {
    gap: Space.sm,
    padding: Space.lg,
    borderRadius: Radius.input,
    backgroundColor: Surface.alt,
    ...continuous,
  },
  head: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: Space.sm },
  reason: { ...UIType.rowTitle, color: Violet[900], flexShrink: 1 },
  date: { ...Type.micro, color: Ink[500] },
  excerpt: { ...Type.body, color: Ink[900] },
  author: { flexDirection: "row", alignItems: "center", gap: Space.sm },
  meta: { ...Type.micro, color: Ink[500], flex: 1 },
  comment: { ...Type.label, color: Ink[500], fontFamily: Font.medium },
  actions: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Space.sm,
    paddingTop: Space.xs,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: Border.hairline,
  },
  error: { ...Type.label, color: Status.error },
});
