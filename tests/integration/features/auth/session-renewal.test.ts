import { useAuthStore } from "@features/auth/store";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { getApiAuthToken, whenTokensRestored } from "@shared/lib/api/auth-token";
import { API_BASE_URL, ApiError, apiRequest } from "@shared/lib/api/client";
import { STORAGE_KEYS } from "@shared/lib/storage/keys";
import * as SecureStore from "expo-secure-store";
import { delay, HttpResponse, http } from "msw";
import { ATHLETE_ACCOUNT, VALID_PASSWORD } from "../../../msw/auth-handlers";
import { server } from "../../../msw/server";

jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);

const ACCESS_TOKEN_KEY = "ironforge.access-token";
const REFRESH_TOKEN_KEY = "ironforge.refresh-token";

const ROTATED_TOKENS = {
  accessToken: "rotated-access-token",
  refreshToken: "rotated-refresh-token",
};

const UNAUTHORIZED_BODY = {
  error: { code: "UNAUTHORIZED", message: "Sessão expirada", details: {} },
};

const protectedRouteThatExpired = (path: string) =>
  http.get(`${API_BASE_URL}${path}`, ({ request }) =>
    request.headers.get("authorization") === `Bearer ${ROTATED_TOKENS.accessToken}`
      ? HttpResponse.json({ ok: true })
      : HttpResponse.json(UNAUTHORIZED_BODY, { status: 401 }),
  );

const refreshRoute = (presentedRefreshTokens: string[]) =>
  http.post(`${API_BASE_URL}/auth/refresh`, async ({ request }) => {
    const body = (await request.json()) as { refreshToken: string };
    presentedRefreshTokens.push(body.refreshToken);
    await delay(10);
    return HttpResponse.json({ ...ROTATED_TOKENS, user: ATHLETE_ACCOUNT.user });
  });

const storedTokens = async () => ({
  accessToken: await SecureStore.getItemAsync(ACCESS_TOKEN_KEY),
  refreshToken: await SecureStore.getItemAsync(REFRESH_TOKEN_KEY),
});

const resetStore = () =>
  useAuthStore.setState({
    user: null,
    role: null,
    athleteProfile: null,
    isAuthenticated: false,
    hasCompletedOnboarding: false,
  });

afterEach(async () => {
  await AsyncStorage.clear();
});

describe("signed-in session", () => {
  beforeEach(async () => {
    resetStore();
    await useAuthStore
      .getState()
      .loginWithPassword(ATHLETE_ACCOUNT.user.email, VALID_PASSWORD, "athlete");
  });

  it("login keeps both tokens in SecureStore and none in AsyncStorage", async () => {
    expect(await storedTokens()).toEqual({
      accessToken: ATHLETE_ACCOUNT.accessToken,
      refreshToken: ATHLETE_ACCOUNT.refreshToken,
    });

    const persisted = await AsyncStorage.getItem(STORAGE_KEYS.auth);
    expect(persisted).toContain(ATHLETE_ACCOUNT.user.email);
    expect(persisted).not.toContain(ATHLETE_ACCOUNT.accessToken);
    expect(persisted).not.toContain(ATHLETE_ACCOUNT.refreshToken);
  });

  it("renews on 401, stores the rotated pair and retries the request once", async () => {
    const presentedRefreshTokens: string[] = [];
    server.use(protectedRouteThatExpired("/plans"), refreshRoute(presentedRefreshTokens));

    await expect(apiRequest("/plans")).resolves.toEqual({ ok: true });

    expect(presentedRefreshTokens).toEqual([ATHLETE_ACCOUNT.refreshToken]);
    expect(await storedTokens()).toEqual(ROTATED_TOKENS);
    expect(useAuthStore.getState().isAuthenticated).toBe(true);
  });

  it("shares one refresh between concurrent 401s", async () => {
    const presentedRefreshTokens: string[] = [];
    server.use(
      protectedRouteThatExpired("/plans"),
      protectedRouteThatExpired("/sessions"),
      protectedRouteThatExpired("/exercises"),
      refreshRoute(presentedRefreshTokens),
    );

    await Promise.all([apiRequest("/plans"), apiRequest("/sessions"), apiRequest("/exercises")]);

    expect(presentedRefreshTokens).toHaveLength(1);
  });

  it("signs out and clears the tokens when the refresh is rejected", async () => {
    server.use(
      protectedRouteThatExpired("/plans"),
      http.post(`${API_BASE_URL}/auth/refresh`, () =>
        HttpResponse.json(UNAUTHORIZED_BODY, { status: 401 }),
      ),
    );

    await expect(apiRequest("/plans")).rejects.toBeInstanceOf(ApiError);

    expect(useAuthStore.getState().isAuthenticated).toBe(false);
    expect(getApiAuthToken()).toBeNull();
    expect(await storedTokens()).toEqual({ accessToken: null, refreshToken: null });
  });

  it("signOut revokes the refresh token and clears SecureStore", async () => {
    const revokedRefreshTokens: string[] = [];
    server.use(
      http.post(`${API_BASE_URL}/auth/logout`, async ({ request }) => {
        const body = (await request.json()) as { refreshToken: string };
        revokedRefreshTokens.push(body.refreshToken);
        return new HttpResponse(null, { status: 204 });
      }),
    );

    await useAuthStore.getState().signOut();

    expect(revokedRefreshTokens).toEqual([ATHLETE_ACCOUNT.refreshToken]);
    expect(useAuthStore.getState().isAuthenticated).toBe(false);
    expect(await storedTokens()).toEqual({ accessToken: null, refreshToken: null });
  });

  it("signOut does not wait for a stuck refresh and revokes the rotated token it drops", async () => {
    const revokedRefreshTokens: string[] = [];
    let markRefreshStarted: () => void = () => undefined;
    let releaseRefresh: () => void = () => undefined;
    let markRotatedRevoked: () => void = () => undefined;
    const refreshStarted = new Promise<void>((resolve) => {
      markRefreshStarted = resolve;
    });
    const refreshReleased = new Promise<void>((resolve) => {
      releaseRefresh = resolve;
    });
    const rotatedRevoked = new Promise<void>((resolve) => {
      markRotatedRevoked = resolve;
    });
    server.use(
      protectedRouteThatExpired("/plans"),
      http.post(`${API_BASE_URL}/auth/refresh`, async () => {
        markRefreshStarted();
        await refreshReleased;
        return HttpResponse.json({ ...ROTATED_TOKENS, user: ATHLETE_ACCOUNT.user });
      }),
      http.post(`${API_BASE_URL}/auth/logout`, async ({ request }) => {
        const body = (await request.json()) as { refreshToken: string };
        revokedRefreshTokens.push(body.refreshToken);
        if (body.refreshToken === ROTATED_TOKENS.refreshToken) markRotatedRevoked();
        return new HttpResponse(null, { status: 204 });
      }),
    );

    const pendingRequest = apiRequest("/plans").catch(() => undefined);
    await refreshStarted;
    await useAuthStore.getState().signOut();

    expect(useAuthStore.getState().isAuthenticated).toBe(false);
    expect(revokedRefreshTokens).toEqual([ATHLETE_ACCOUNT.refreshToken]);

    releaseRefresh();
    await pendingRequest;
    await rotatedRevoked;

    expect(revokedRefreshTokens).toEqual([
      ATHLETE_ACCOUNT.refreshToken,
      ROTATED_TOKENS.refreshToken,
    ]);
    expect(getApiAuthToken()).toBeNull();
    expect(await storedTokens()).toEqual({ accessToken: null, refreshToken: null });
  });

  it.each([
    [
      "a 502",
      () =>
        HttpResponse.json(
          { error: { code: "BAD_GATEWAY", message: "Bad gateway" } },
          { status: 502 },
        ),
    ],
    ["a network error", () => HttpResponse.error()],
  ])(
    "keeps the session and the tokens when the refresh fails with %s",
    async (_label, refreshResponse) => {
      server.use(
        protectedRouteThatExpired("/plans"),
        http.post(`${API_BASE_URL}/auth/refresh`, refreshResponse),
      );

      await expect(apiRequest("/plans")).rejects.toThrow();

      expect(useAuthStore.getState().isAuthenticated).toBe(true);
      expect(await storedTokens()).toEqual({
        accessToken: ATHLETE_ACCOUNT.accessToken,
        refreshToken: ATHLETE_ACCOUNT.refreshToken,
      });
    },
  );

  it("signOut still revokes when a SecureStore delete throws", async () => {
    const revokedRefreshTokens: string[] = [];
    server.use(
      http.post(`${API_BASE_URL}/auth/logout`, async ({ request }) => {
        const body = (await request.json()) as { refreshToken: string };
        revokedRefreshTokens.push(body.refreshToken);
        return new HttpResponse(null, { status: 204 });
      }),
    );
    jest.mocked(SecureStore.deleteItemAsync).mockRejectedValueOnce(new Error("keychain locked"));

    await expect(useAuthStore.getState().signOut()).resolves.toBeUndefined();

    expect(revokedRefreshTokens).toEqual([ATHLETE_ACCOUNT.refreshToken]);
    expect(useAuthStore.getState().isAuthenticated).toBe(false);
  });

  it("signOut still clears SecureStore when the logout call fails", async () => {
    server.use(http.post(`${API_BASE_URL}/auth/logout`, () => HttpResponse.error()));

    await expect(useAuthStore.getState().signOut()).resolves.toBeUndefined();

    expect(useAuthStore.getState().isAuthenticated).toBe(false);
    expect(await storedTokens()).toEqual({ accessToken: null, refreshToken: null });
  });
});

describe("signIn", () => {
  beforeEach(resetStore);

  it("marks the session authenticated only after the tokens are stored", async () => {
    let finishWrite: () => void = () => undefined;
    jest.mocked(SecureStore.setItemAsync).mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          finishWrite = resolve;
        }),
    );

    const signingIn = useAuthStore.getState().signIn(ATHLETE_ACCOUNT.user, {
      accessToken: ATHLETE_ACCOUNT.accessToken,
      refreshToken: ATHLETE_ACCOUNT.refreshToken,
    });

    expect(useAuthStore.getState().isAuthenticated).toBe(false);
    finishWrite();
    await signingIn;
    expect(useAuthStore.getState().isAuthenticated).toBe(true);
  });
});

describe("app launch", () => {
  beforeEach(resetStore);

  it("wipes keychain tokens left over when the profile is signed out", async () => {
    await SecureStore.setItemAsync(ACCESS_TOKEN_KEY, ATHLETE_ACCOUNT.accessToken);
    await SecureStore.setItemAsync(REFRESH_TOKEN_KEY, ATHLETE_ACCOUNT.refreshToken);

    await useAuthStore.persist.rehydrate();
    await whenTokensRestored();
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(getApiAuthToken()).toBeNull();
    expect(await storedTokens()).toEqual({ accessToken: null, refreshToken: null });
  });

  it("drops a legacy token persisted in AsyncStorage and asks for sign-in again", async () => {
    await AsyncStorage.setItem(
      STORAGE_KEYS.auth,
      JSON.stringify({
        state: {
          token: "legacy-access-token",
          user: { ...ATHLETE_ACCOUNT.user },
          role: "athlete",
          isAuthenticated: true,
          hasCompletedOnboarding: true,
        },
        version: 0,
      }),
    );

    await useAuthStore.persist.rehydrate();
    await whenTokensRestored();

    expect(await AsyncStorage.getItem(STORAGE_KEYS.auth)).not.toContain("legacy-access-token");
    expect(useAuthStore.getState().isAuthenticated).toBe(false);
    expect(getApiAuthToken()).toBeNull();
  });

  it("restores the tokens from SecureStore and keeps the session", async () => {
    await SecureStore.setItemAsync(ACCESS_TOKEN_KEY, ATHLETE_ACCOUNT.accessToken);
    await SecureStore.setItemAsync(REFRESH_TOKEN_KEY, ATHLETE_ACCOUNT.refreshToken);
    await AsyncStorage.setItem(
      STORAGE_KEYS.auth,
      JSON.stringify({ state: { role: "athlete", isAuthenticated: true }, version: 1 }),
    );

    await useAuthStore.persist.rehydrate();

    await expect(apiRequest("/auth/me")).resolves.toMatchObject({ id: ATHLETE_ACCOUNT.user.id });
    expect(useAuthStore.getState().isAuthenticated).toBe(true);
  });

  it("signs out when the profile says signed in but SecureStore has no tokens", async () => {
    await AsyncStorage.setItem(
      STORAGE_KEYS.auth,
      JSON.stringify({ state: { role: "athlete", isAuthenticated: true }, version: 1 }),
    );

    await useAuthStore.persist.rehydrate();
    await whenTokensRestored();

    expect(useAuthStore.getState().isAuthenticated).toBe(false);
  });

  it("treats an unreadable SecureStore as signed out", async () => {
    jest.mocked(SecureStore.getItemAsync).mockRejectedValueOnce(new Error("keystore unavailable"));
    await AsyncStorage.setItem(
      STORAGE_KEYS.auth,
      JSON.stringify({ state: { role: "athlete", isAuthenticated: true }, version: 1 }),
    );

    await useAuthStore.persist.rehydrate();
    await whenTokensRestored();

    expect(getApiAuthToken()).toBeNull();
    expect(useAuthStore.getState().isAuthenticated).toBe(false);
  });
});
