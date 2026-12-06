import Constants from "expo-constants";

/** L'API en service, en HTTPS : seul repli possible hors développement. */
const API_EN_SERVICE = "https://api-yessal.kasigroupe.tech/api";

function getDefaultApiUrl() {
  const envUrl = process.env.EXPO_PUBLIC_API_URL;
  if (envUrl) return envUrl.replace(/\/+$/, "");

  /* Les replis vers le Metro local (http://<ip>:8000, localhost) ne servent
     qu'en développement : un build de store sans variable doit parler à l'API
     en service, jamais à une adresse locale en clair (relecteurs des stores). */
  if (!__DEV__) return API_EN_SERVICE;

  const hostUri = Constants.expoConfig?.hostUri;
  if (hostUri) {
    const normalizedHostUri = hostUri.includes("://") ? hostUri : `http://${hostUri}`;
    const host = new URL(normalizedHostUri).hostname;
    return `http://${host}:8000/api`;
  }

  return "http://localhost:8000/api";
}

/** Le site web, pour les pages qui n'existent que là (confidentialité).
 *  Déclaré par profil dans `eas.json` ; le repli est le domaine en service. */
function getWebUrl() {
  const envUrl = process.env.EXPO_PUBLIC_WEB_URL;
  return (envUrl || "https://yessal.kasigroupe.tech").replace(/\/+$/, "");
}

export const Config = {
  API_URL: getDefaultApiUrl(),
  WEB_URL: getWebUrl(),
  API_TIMEOUT: 10_000,
  TOKEN_KEY: "yessal_access_token",
  REFRESH_KEY: "yessal_refresh_token",
  APP_NAME: "Yessal Gui",
} as const;
