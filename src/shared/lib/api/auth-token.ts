import * as SecureStore from "expo-secure-store";

const ACCESS_TOKEN_KEY = "ironforge.access-token";
const REFRESH_TOKEN_KEY = "ironforge.refresh-token";

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

let accessToken: string | null = null;
let refreshToken: string | null = null;
let restoring: Promise<void> = Promise.resolve();

export const setApiAuthToken = (token: string | null): void => {
  accessToken = token;
};

export const getApiAuthToken = (): string | null => accessToken;

export const getRefreshToken = (): string | null => refreshToken;

export const saveTokens = async (tokens: AuthTokens): Promise<void> => {
  accessToken = tokens.accessToken;
  refreshToken = tokens.refreshToken;
  await Promise.all([
    SecureStore.setItemAsync(ACCESS_TOKEN_KEY, tokens.accessToken),
    SecureStore.setItemAsync(REFRESH_TOKEN_KEY, tokens.refreshToken),
  ]);
};

export const clearTokens = async (): Promise<void> => {
  accessToken = null;
  refreshToken = null;
  await Promise.all([
    SecureStore.deleteItemAsync(ACCESS_TOKEN_KEY),
    SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY),
  ]);
};

export const restoreTokens = (): Promise<void> => {
  restoring = Promise.all([
    SecureStore.getItemAsync(ACCESS_TOKEN_KEY),
    SecureStore.getItemAsync(REFRESH_TOKEN_KEY),
  ]).then(
    ([storedAccessToken, storedRefreshToken]) => {
      accessToken = storedAccessToken;
      refreshToken = storedRefreshToken;
    },
    () => {
      accessToken = null;
      refreshToken = null;
    },
  );
  return restoring;
};

export const whenTokensRestored = (): Promise<void> => restoring;
