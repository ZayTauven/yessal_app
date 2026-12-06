/**
 * types/moderation.types.ts — signaler un message, bloquer un membre.
 *
 * Exigés par Apple (règle 1.2 : contenu publié par les membres) et par Google
 * Play. Contrat écrit d'après la vue Django livrée le 2026-12-05
 * (`comms/` : `blocks/`, `messages/<id>/report/`).
 */
import type { UserRole } from "./auth.types";

/** Le membre bloqué, tel que `GET comms/blocks/` le décrit. */
export interface BlockedMember {
  id: number;
  name: string;
  avatar?: string | null;
  daara_name?: string | null;
  role?: UserRole | null;
  title?: string | null;
}

/** Une ligne de `GET comms/blocks/`. */
export interface Block {
  user: BlockedMember;
  created_at: string;
}

/** `POST comms/blocks/` en 201. */
export interface BlockResult {
  detail: string;
  user: BlockedMember;
}

/** Les six motifs que le serveur accepte — valeurs exactes. */
export type ReportReason = "harcelement" | "haine" | "violence" | "sexuel" | "arnaque" | "autre";

export interface ReportPayload {
  reason: ReportReason;
  /** Facultatif, 500 caractères au plus. */
  comment?: string;
}

/** `POST comms/messages/<id>/report/` : 201 (nouveau) ou 200 (déjà signalé). */
export interface ReportResult {
  id: number;
  detail: string;
}

/** `POST profile/accept-terms/`. */
export interface TermsAcceptance {
  terms_accepted_at: string;
}

/**
 * Un signalement vu par un modérateur de salon — `GET comms/<chat_id>/reports/`.
 *
 * `reporter` est TOUJOURS `null` côté modérateur : il ne voit jamais qui a
 * signalé. Un message signalé plusieurs fois n'apparaît qu'une fois
 * (`reports_on_message` dit combien de membres l'ont signalé).
 */
export interface ChatReport {
  id: number;
  status: string;
  reason: ReportReason;
  reason_label: string;
  comment?: string | null;
  /** Le texte du message signalé, figé au moment du signalement. */
  content?: string | null;
  message: {
    id: number;
    message_type: string;
    is_deleted: boolean;
    has_file: boolean;
    sent_at: string;
  } | null;
  chat: { id: number; chat_type: string; name: string } | null;
  reporter: null;
  reported_user: BlockedMember | null;
  reports_on_message: number;
  created_at: string;
}

export interface ChatReportsResponse {
  open_count: number;
  results: ChatReport[];
}

/** Ce qu'un modérateur de salon peut faire d'un signalement. Pas de suspension. */
export type ChatReportAction = "dismiss" | "delete_message" | "remove_from_chat";
