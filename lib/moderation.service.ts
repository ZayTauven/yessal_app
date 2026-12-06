/**
 * lib/moderation.service.ts — signaler un message, bloquer un membre.
 *
 * Exigés par Apple (1.2) et Google Play pour toute messagerie entre membres.
 * Le serveur tranche tout : il refuse de bloquer soi-même, un administrateur
 * ou un compte supprimé (400 `{detail}`), et de signaler ses propres messages,
 * les messages système, les cartes de Jëf et les messages supprimés. Ses
 * phrases sont écrites pour le membre : l'appelant les affiche telles quelles
 * (`messageApi`).
 *
 * Un signalement envoie de VRAIS courriels et notifications aux
 * administrateurs : ne jamais l'appeler pour essayer.
 */
import api from "./api";

import type {
  Block,
  BlockResult,
  ChatReportAction,
  ChatReportsResponse,
  ReportPayload,
  ReportReason,
  ReportResult,
} from "@/types/moderation.types";

/** Les motifs, dans l'ordre de l'écran, avec leur libellé. */
export const REPORT_REASONS: { value: ReportReason; label: string }[] = [
  { value: "harcelement", label: "Harcèlement ou insultes" },
  { value: "haine", label: "Propos haineux" },
  { value: "violence", label: "Menaces ou violence" },
  { value: "sexuel", label: "Contenu sexuel" },
  /* La valeur reste `arnaque` ; « spam » n'est pas un mot du terrain. */
  { value: "arnaque", label: "Arnaque ou publicité" },
  { value: "autre", label: "Autre raison" },
];

/** Plafond du commentaire, fixé par le serveur. */
export const REPORT_COMMENT_MAX = 500;

export const ModerationService = {
  async getBlocks(): Promise<Block[]> {
    const data = await api.get<Block[] | { results?: Block[] }>("comms/blocks/");
    return Array.isArray(data) ? data : (data?.results ?? []);
  },

  async blockUser(userId: number): Promise<BlockResult> {
    return api.post<BlockResult>("comms/blocks/", { user: userId });
  },

  async unblockUser(userId: number): Promise<{ detail: string }> {
    return api.delete<{ detail: string }>(`comms/blocks/${userId}/`);
  },

  /** 201 : nouveau signalement · 200 : déjà signalé. Les deux portent `detail`. */
  async reportMessage(messageId: number, payload: ReportPayload): Promise<ReportResult> {
    const comment = payload.comment?.trim();
    return api.post<ReportResult>(`comms/messages/${messageId}/report/`, {
      reason: payload.reason,
      ...(comment ? { comment: comment.slice(0, REPORT_COMMENT_MAX) } : {}),
    });
  },

  /**
   * Les signalements ouverts d'un salon. Réservé à ses modérateurs, au
   * coordinateur de son Daara et à l'administration : 403 pour les autres —
   * l'appelant le traite en silence (un membre ordinaire n'a rien à voir).
   */
  async getChatReports(chatId: number): Promise<ChatReportsResponse> {
    const data = await api.get<ChatReportsResponse>(`comms/${chatId}/reports/`);
    return { open_count: data?.open_count ?? 0, results: data?.results ?? [] };
  },

  /**
   * Traiter un signalement de salon. 400 `{action}` quand l'auteur ne peut pas
   * être retiré (modérateur, ou présent par son titre) : phrase du serveur à
   * afficher telle quelle.
   */
  async resolveChatReport(
    chatId: number,
    reportId: number,
    action: ChatReportAction,
    note?: string,
  ): Promise<{ detail?: string }> {
    return api.post<{ detail?: string }>(`comms/${chatId}/reports/${reportId}/resolve/`, {
      action,
      ...(note?.trim() ? { note: note.trim() } : {}),
    });
  },
};

export default ModerationService;
