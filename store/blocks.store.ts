/**
 * store/blocks.store.ts — les membres que j'ai bloqués.
 *
 * Le serveur retire déjà de ses listes (fil, aperçu, non-lus) les messages des
 * membres bloqués. Le temps réel, lui, n'est PAS filtré : un `new-message`
 * poussé par Pusher arrive tel quel. L'écran de conversation consulte donc
 * cette liste pour l'ignorer — par `getState()`, toujours à jour, depuis
 * l'écouteur.
 *
 * Chargée à l'ouverture de la messagerie, rechargée après chaque blocage ou
 * déblocage. Vidée quand la session tombe : le membre suivant sur ce
 * téléphone n'hérite pas des blocages du précédent.
 */
import { create } from "zustand";

import { ModerationService } from "@/lib/moderation.service";
import { useAuthStore } from "@/store/auth.store";
import type { Block, BlockResult } from "@/types/moderation.types";

interface BlocksState {
  blocks: Block[];
  /** Les identifiants seuls, pour les tests rapides (`includes`). */
  ids: number[];
  status: "idle" | "loading" | "ready" | "failed";
  /** Relit la liste. Ne lève jamais : un échec laisse la liste précédente. */
  load: () => Promise<void>;
  /** Lève une `ApiError` sur refus (400 : soi-même, administrateur, compte supprimé). */
  block: (userId: number) => Promise<BlockResult>;
  /** Rend la phrase du serveur. Lève sur refus (404). */
  unblock: (userId: number) => Promise<string>;
  reset: () => void;
}

let enVol: Promise<void> | null = null;

function avecIds(blocks: Block[]) {
  return { blocks, ids: blocks.map((b) => b.user.id) };
}

export const useBlocksStore = create<BlocksState>((set, get) => ({
  blocks: [],
  ids: [],
  status: "idle",

  load: () => {
    if (enVol) return enVol;
    set((s) => ({ status: s.status === "ready" ? "ready" : "loading" }));
    enVol = ModerationService.getBlocks()
      .then((blocks) => set({ ...avecIds(blocks), status: "ready" }))
      .catch(() => set((s) => ({ status: s.status === "ready" ? "ready" : "failed" })))
      .finally(() => {
        enVol = null;
      });
    return enVol;
  },

  block: async (userId) => {
    const result = await ModerationService.blockUser(userId);
    /* Tout de suite dans la liste locale — le filtre temps réel s'applique
       sans attendre la relecture. */
    if (!get().ids.includes(userId)) {
      set(avecIds([{ user: result.user ?? { id: userId, name: "" }, created_at: new Date().toISOString() }, ...get().blocks]));
    }
    void get().load();
    return result;
  },

  unblock: async (userId) => {
    const result = await ModerationService.unblockUser(userId);
    set(avecIds(get().blocks.filter((b) => b.user.id !== userId)));
    void get().load();
    return result?.detail ?? "";
  },

  reset: () => set({ blocks: [], ids: [], status: "idle" }),
}));

useAuthStore.subscribe((etat, precedent) => {
  if (precedent.user?.id !== etat.user?.id) useBlocksStore.getState().reset();
});

/** Ce membre est-il bloqué ? Hors React (écouteurs temps réel). */
export function estBloque(userId: number | null | undefined): boolean {
  return userId != null && useBlocksStore.getState().ids.includes(userId);
}
