import { Alert } from "react-native";
import * as WebBrowser from "expo-web-browser";

import { Config } from "@/constants/configs";

/**
 * La politique de confidentialité vit sur le site web (`/confidentialite`) :
 * une seule rédaction, que le web et le mobile montrent à l'identique. On
 * l'ouvre dans le navigateur intégré, pour que le retour à l'app reste à un
 * geste.
 */
export const CONFIDENTIALITE_URL = `${Config.WEB_URL}/confidentialite`;

/** Les conditions d'utilisation, même principe : une rédaction, sur le web. */
export const CONDITIONS_URL = `${Config.WEB_URL}/conditions`;

export async function ouvrirConditions(): Promise<void> {
  try {
    await WebBrowser.openBrowserAsync(CONDITIONS_URL);
  } catch {
    Alert.alert(
      "Page indisponible",
      `Les conditions d'utilisation n'ont pas pu s'ouvrir. Elles sont consultables sur ${CONDITIONS_URL}.`,
    );
  }
}

export async function ouvrirConfidentialite(): Promise<void> {
  try {
    await WebBrowser.openBrowserAsync(CONFIDENTIALITE_URL);
  } catch {
    Alert.alert(
      "Page indisponible",
      `La politique de confidentialité n'a pas pu s'ouvrir. Elle est consultable sur ${CONFIDENTIALITE_URL}.`,
    );
  }
}
