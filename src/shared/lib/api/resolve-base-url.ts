import { z } from "zod";

const API_PORT = 3333;

const ReleaseApiUrlSchema = z
  .string()
  .url()
  .refine((value) => value.startsWith("https://"));

const DevelopmentApiUrlSchema = z
  .string()
  .url()
  .refine((value) => value.startsWith("https://") || value.startsWith("http://"));

interface ResolveApiBaseUrlInput {
  envUrl?: string;
  hostUri?: string | null;
  platformOS: string;
  isDevelopment: boolean;
  port?: number;
}

export function resolveApiBaseUrl(input: ResolveApiBaseUrlInput): string {
  if (input.envUrl || !input.isDevelopment) {
    const schema = input.isDevelopment ? DevelopmentApiUrlSchema : ReleaseApiUrlSchema;
    const parsed = schema.safeParse(input.envUrl);
    if (!parsed.success) {
      throw new Error(
        input.isDevelopment
          ? "EXPO_PUBLIC_API_URL must be an http(s) URL"
          : "EXPO_PUBLIC_API_URL must be set to an https URL in release builds",
      );
    }
    return parsed.data;
  }

  const port = input.port ?? API_PORT;
  const host = input.hostUri?.split(":")[0];
  if (host) return `http://${host}:${port}`;

  return input.platformOS === "android" ? `http://10.0.2.2:${port}` : `http://localhost:${port}`;
}
