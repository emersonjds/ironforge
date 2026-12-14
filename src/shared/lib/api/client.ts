import Constants from "expo-constants";
import { Platform } from "react-native";
import {
  type AuthTokens,
  getApiAuthToken,
  getRefreshToken,
  getTokenGeneration,
  whenTokensRestored,
} from "./auth-token";
import { resolveApiBaseUrl } from "./resolve-base-url";

// Em dev o Expo expõe o host que serve o bundle (hostUri) — é o mesmo endereço
// que alcança a API tanto no emulador quanto num celular físico na mesma rede,
// então não depende de configurar EXPO_PUBLIC_API_URL na mão em cada ambiente.
const API_BASE_URL = resolveApiBaseUrl({
  envUrl: process.env.EXPO_PUBLIC_API_URL,
  hostUri: Constants.expoConfig?.hostUri ?? Constants.expoGoConfig?.debuggerHost ?? null,
  platformOS: Platform.OS,
  isDevelopment: __DEV__,
});

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code: string | null,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

type UnauthorizedHandler = () => void | Promise<void>;
type RefreshHandler = (refreshToken: string) => Promise<AuthTokens>;

let unauthorizedHandler: UnauthorizedHandler | null = null;
let refreshHandler: RefreshHandler | null = null;
let inFlightRefresh: Promise<string | null> | null = null;

const ROUTES_WITHOUT_ACCESS_TOKEN = new Set([
  "/auth/login",
  "/auth/register",
  "/auth/refresh",
  "/auth/logout",
]);

export const setRefreshHandler = (handler: RefreshHandler | null): void => {
  refreshHandler = handler;
};

/**
 * The API rotates the refresh token and revokes the whole family on reuse,
 * so concurrent 401s must share a single refresh.
 */
const refreshOnce = (): Promise<string | null> => {
  if (inFlightRefresh) return inFlightRefresh;

  const refreshToken = getRefreshToken();
  if (!refreshToken || !refreshHandler) return Promise.resolve(null);

  inFlightRefresh = refreshHandler(refreshToken)
    .then((tokens) => tokens.accessToken)
    .finally(() => {
      inFlightRefresh = null;
    });
  return inFlightRefresh;
};

/**
 * Registrado pelo store de auth na inicialização (evita client.ts → store,
 * que criaria import circular já que o store importa deste módulo).
 */
export function setUnauthorizedHandler(handler: UnauthorizedHandler | null): void {
  unauthorizedHandler = handler;
}

interface RequestOptions {
  method?: "GET" | "POST" | "PATCH" | "DELETE";
  body?: unknown;
  signal?: AbortSignal;
}

const REQUEST_TIMEOUT_MS = 15_000;

const send = async (
  path: string,
  options: RequestOptions,
  token: string | null,
): Promise<Response> => {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  if (options.signal?.aborted) controller.abort();
  options.signal?.addEventListener("abort", () => controller.abort());
  try {
    return await fetch(`${API_BASE_URL}${path}`, {
      method: options.method ?? "GET",
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
  } finally {
    clearTimeout(timeout);
  }
};

const renewAccessToken = async (sentToken: string | null): Promise<string | null> => {
  const currentToken = getApiAuthToken();
  if (currentToken && currentToken !== sentToken) return currentToken;
  try {
    return await refreshOnce();
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) await unauthorizedHandler?.();
    throw error;
  }
};

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  await whenTokensRestored();
  const sentToken = getApiAuthToken();
  const sentGeneration = getTokenGeneration();
  let response = await send(path, options, sentToken);

  if (
    response.status === 401 &&
    !ROUTES_WITHOUT_ACCESS_TOKEN.has(path) &&
    getTokenGeneration() === sentGeneration
  ) {
    const renewedToken = await renewAccessToken(sentToken);
    if (renewedToken) response = await send(path, options, renewedToken);
    if (response.status === 401) await unauthorizedHandler?.();
  }

  if (!response.ok) {
    // A API responde { error: { code, message, details } }; versões antigas usavam o topo.
    const payload = (await response.json().catch(() => null)) as {
      error?: { code?: string; message?: string };
      code?: string;
      message?: string;
    } | null;
    const failure = payload?.error ?? payload ?? undefined;
    throw new ApiError(
      failure?.message ?? `Erro ao chamar ${path}`,
      response.status,
      failure?.code ?? null,
    );
  }

  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

export { API_BASE_URL };
