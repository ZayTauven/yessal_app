/**
 * lib/blocage.ts — bloquer et débloquer un membre, avec leur confirmation.
 *
 * Un seul texte pour les quatre endroits qui le proposent (en-tête d'une
 * discussion directe, membres d'un salon, après un signalement, liste des
 * bloqués) : l'effet se dit en une phrase, la même partout.
 *
 * Les refus du serveur (soi-même, administrateur, compte supprimé, 404) sont
 * affichés tels quels.
 */
import { Alert } from "react-native";

import { estPanneReseau, messageApi } from "@/lib/api";
import { NBSP } from "@/lib/format";
import { useBlocksStore } from "@/store/blocks.store";

/*
  L'effet RÉEL du blocage côté serveur (2026-12-05) : ses messages sont masqués
  partout, il ne peut plus écrire en privé — mais il lit toujours les salons
  communs. On le dit, plutôt qu'une promesse plus large que la vérité.
*/
export const EFFET_BLOCAGE =
  "Vous ne verrez plus ses messages, ni en privé ni dans les salons, et il ne pourra plus vous écrire en privé. Il ne reçoit aucune notification de ce blocage. Dans les salons, il peut encore lire vos messages.";

/** La même chose au pluriel, en tête de la liste des membres bloqués. */
export const EFFET_BLOCAGE_PLURIEL =
  "Vous ne voyez plus leurs messages, ni en privé ni dans les salons, et ils ne peuvent plus vous écrire en privé. Ils ne reçoivent aucune notification de ce blocage. Dans les salons, ils peuvent encore lire vos messages.";

export const COMMENT_BLOQUER = `Pour bloquer quelqu'un${NBSP}: menu ⋮ d'une discussion privée, ou touchez son nom dans la liste des membres d'un salon.`;

/** « Fatou Diop » → « Fatou » : les boutons restent courts. */
export function prenom(nom: string | null | undefined): string {
  return (nom ?? "").trim().split(/\s+/)[0] || "ce membre";
}

const RESEAU = "Vérifiez votre connexion internet, puis réessayez.";

interface Cible {
  id: number;
  name: string;
}

/** Bloque SANS demander — l'appelant a déjà confirmé. Rend vrai si c'est fait. */
export async function bloquer(cible: Cible): Promise<boolean> {
  try {
    const { detail } = await useBlocksStore.getState().block(cible.id);
    Alert.alert("Membre bloqué", detail || `${cible.name} est bloqué.`);
    return true;
  } catch (erreur) {
    Alert.alert(
      "Blocage impossible",
      estPanneReseau(erreur) ? RESEAU : messageApi(erreur, "Le blocage n'a pas été enregistré."),
    );
    return false;
  }
}

/** Demande confirmation, puis bloque. `apres` n'est appelé qu'en cas de succès. */
export function confirmerBlocage(cible: Cible, apres?: () => void) {
  Alert.alert(`Bloquer ${cible.name}${NBSP}?`, EFFET_BLOCAGE, [
    { text: "Annuler", style: "cancel" },
    {
      text: "Bloquer",
      style: "destructive",
      onPress: () => {
        void bloquer(cible).then((ok) => ok && apres?.());
      },
    },
  ]);
}

/** Demande confirmation, puis débloque. `apres` n'est appelé qu'en cas de succès. */
export function confirmerDeblocage(cible: Cible, apres?: () => void) {
  Alert.alert(
    `Débloquer ${cible.name}${NBSP}?`,
    "Il pourra de nouveau vous écrire en privé, et vous verrez de nouveau ses messages.",
    [
      { text: "Annuler", style: "cancel" },
      {
        text: "Débloquer",
        onPress: async () => {
          try {
            await useBlocksStore.getState().unblock(cible.id);
            apres?.();
          } catch (erreur) {
            Alert.alert(
              "Déblocage impossible",
              estPanneReseau(erreur) ? RESEAU : messageApi(erreur, "Le déblocage n'a pas été enregistré."),
            );
          }
        },
      },
    ],
  );
}
