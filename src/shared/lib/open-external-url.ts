import { WEB_PANEL_URL } from "@shared/config/web-panel";
import { Linking } from "react-native";

export const OPEN_URL_ERROR = "Não foi possível abrir este link.";

const YOUTUBE_HOSTS = [
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "youtu.be",
  "youtube-nocookie.com",
  "www.youtube-nocookie.com",
];

const trustedHosts = (): string[] =>
  WEB_PANEL_URL ? [...YOUTUBE_HOSTS, new URL(WEB_PANEL_URL).hostname] : YOUTUBE_HOSTS;

const isTrusted = (rawUrl: string): boolean => {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    return false;
  }
  if (url.protocol !== "https:" || url.username || url.password) return false;
  return trustedHosts().some((host) => url.hostname === host || url.hostname.endsWith(`.${host}`));
};

export const openExternalUrl = async (rawUrl: string): Promise<"opened" | "blocked"> => {
  if (!isTrusted(rawUrl)) return "blocked";
  try {
    await Linking.openURL(rawUrl);
    return "opened";
  } catch {
    return "blocked";
  }
};
