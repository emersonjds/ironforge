import { z } from "zod";

const WebPanelUrlSchema = z
  .string()
  .url()
  .refine((value) => value.startsWith("https://"));

export const parseWebPanelUrl = (raw: string | undefined): string | null => {
  const parsed = WebPanelUrlSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
};

export const WEB_PANEL_URL = parseWebPanelUrl(process.env.EXPO_PUBLIC_WEB_PANEL_URL);
