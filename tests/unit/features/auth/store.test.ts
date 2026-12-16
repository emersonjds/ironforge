import { fetchMe, login, registerWithInvite } from "@features/auth/api";
import { AlreadySignedInError, useAuthStore } from "@features/auth/store";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { getApiAuthToken, whenTokensRestored } from "@shared/lib/api/auth-token";
import { ApiError, apiRequest } from "@shared/lib/api/client";
import { STORAGE_KEYS } from "@shared/lib/storage/keys";
import { getPurgeEpoch } from "@shared/lib/storage/user-data";
import * as SecureStore from "expo-secure-store";
import type { User } from "@/types/domain";

jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);

jest.mock("@features/auth/api", () => ({
  ...jest.requireActual("@features/auth/api"),
  login: jest.fn(),
  fetchMe: jest.fn(),
  logout: jest.fn().mockResolvedValue(undefined),
  registerWithInvite: jest.fn(),
}));

const loginMock = login as jest.MockedFunction<typeof login>;
const fetchMeMock = fetchMe as jest.MockedFunction<typeof fetchMe>;

const BASE_USER: User = {
  id: "user-1",
  email: "aluno@ironforge.test",
  displayName: "Bruno Aluno",
  avatarUrl: null,
  createdAt: "2026-01-01T00:00:00.000Z",
};

const TOKENS = { accessToken: "token-1", refreshToken: "refresh-1" };

describe("useAuthStore", () => {
  beforeEach(() => {
    loginMock.mockReset();
    fetchMeMock.mockReset();
    useAuthStore.setState({
      user: null,
      role: null,
      athleteProfile: null,
      isAuthenticated: false,
      hasCompletedOnboarding: false,
    });
  });

  describe("signIn", () => {
    it("athlete without athleteProfile: default profile with no coach and onboarding pending", async () => {
      await useAuthStore.getState().signIn(BASE_USER, TOKENS);

      const state = useAuthStore.getState();
      expect(state.role).toBe("athlete");
      expect(state.athleteProfile?.coachId).toBeNull();
      expect(state.hasCompletedOnboarding).toBe(false);
      expect(getApiAuthToken()).toBe("token-1");
    });

    it("coach sem athleteProfile: coachId nulo e onboarding sempre completo", async () => {
      await useAuthStore.getState().signIn(BASE_USER, TOKENS, undefined, "coach");

      const state = useAuthStore.getState();
      expect(state.role).toBe("coach");
      expect(state.athleteProfile?.coachId).toBeNull();
      expect(state.hasCompletedOnboarding).toBe(true);
    });

    it("com athleteProfile explícito: usa o onboardingCompleted do perfil recebido", async () => {
      await useAuthStore.getState().signIn(BASE_USER, TOKENS, {
        userId: BASE_USER.id,
        coachId: "coach-x",
        goal: "hypertrophy",
        experienceLevel: "intermediate",
        unitSystem: "kg",
        bodyweightKg: null,
        restrictions: [],
        videoPerformerPref: "any",
        onboardingCompleted: true,
      });

      const state = useAuthStore.getState();
      expect(state.athleteProfile?.coachId).toBe("coach-x");
      expect(state.hasCompletedOnboarding).toBe(true);
    });
  });

  describe("signOut", () => {
    it("limpa o estado e o token da API", async () => {
      await useAuthStore.getState().signIn(BASE_USER, TOKENS);

      await useAuthStore.getState().signOut();

      const state = useAuthStore.getState();
      expect(state.user).toBeNull();
      expect(getApiAuthToken()).toBeNull();
      expect(state.isAuthenticated).toBe(false);
      expect(getApiAuthToken()).toBeNull();
    });
  });

  describe("signUpWithInvite", () => {
    const REGISTRATION = {
      email: "novo@ironforge.test",
      password: "senha-forte-2026",
      displayName: "Novo",
      inviteToken: "invite-1",
    };

    it("purges the previous owner's data and keeps the new tokens in SecureStore", async () => {
      jest.mocked(registerWithInvite).mockResolvedValue({
        accessToken: "invite-access",
        refreshToken: "invite-refresh",
        user: {
          id: "user-B",
          email: "novo@ironforge.test",
          displayName: "Novo",
          avatarUrl: null,
          coachId: "coach-1",
          athleteId: "athlete-B",
          createdAt: "2026-01-01T00:00:00.000Z",
        },
      });
      useAuthStore.setState({ dataOwnerId: "A" });
      const purgesBefore = getPurgeEpoch();

      await useAuthStore.getState().signUpWithInvite(REGISTRATION);

      expect(getPurgeEpoch()).toBe(purgesBefore + 1);
      expect(useAuthStore.getState().dataOwnerId).toBe("user-B");
      expect(await SecureStore.getItemAsync("ironforge.access-token")).toBe("invite-access");
      expect(await SecureStore.getItemAsync("ironforge.refresh-token")).toBe("invite-refresh");
    });

    it("refuses to register while a session is open", async () => {
      jest.mocked(registerWithInvite).mockClear();
      useAuthStore.setState({ isAuthenticated: true });

      await expect(useAuthStore.getState().signUpWithInvite(REGISTRATION)).rejects.toBeInstanceOf(
        AlreadySignedInError,
      );
      expect(registerWithInvite).not.toHaveBeenCalled();
    });
  });

  describe("setUser", () => {
    it("substitui apenas o usuário mantendo o resto do estado", async () => {
      await useAuthStore.getState().signIn(BASE_USER, TOKENS);
      const updated: User = { ...BASE_USER, displayName: "Novo Nome" };

      useAuthStore.getState().setUser(updated);

      expect(useAuthStore.getState().user?.displayName).toBe("Novo Nome");
      expect(getApiAuthToken()).toBe("token-1");
    });
  });

  describe("completeOnboarding", () => {
    it("com athleteProfile presente: aplica o patch e marca onboarding completo", async () => {
      await useAuthStore.getState().signIn(BASE_USER, TOKENS);

      useAuthStore.getState().completeOnboarding({ goal: "strength" });

      const state = useAuthStore.getState();
      expect(state.athleteProfile?.goal).toBe("strength");
      expect(state.athleteProfile?.onboardingCompleted).toBe(true);
      expect(state.hasCompletedOnboarding).toBe(true);
    });

    it("sem athleteProfile (ex.: coach): mantém athleteProfile nulo mas marca onboarding completo", () => {
      useAuthStore.setState({ athleteProfile: null });

      useAuthStore.getState().completeOnboarding({ goal: "strength" });

      const state = useAuthStore.getState();
      expect(state.athleteProfile).toBeNull();
      expect(state.hasCompletedOnboarding).toBe(true);
    });
  });

  describe("loginWithPassword", () => {
    it("sucesso: chama signIn com o usuário retornado pela API", async () => {
      loginMock.mockResolvedValue({
        accessToken: "access-1",
        refreshToken: "refresh-1",
        user: {
          id: "user-1",
          email: "aluno@ironforge.test",
          displayName: "Bruno Aluno",
          avatarUrl: null,
          coachId: "coach-real",
          athleteId: "athlete-1",
          createdAt: "2026-01-01T00:00:00.000Z",
        },
      });

      await useAuthStore
        .getState()
        .loginWithPassword("aluno@ironforge.test", "senha-123", "athlete");

      const state = useAuthStore.getState();
      expect(state.isAuthenticated).toBe(true);
      expect(getApiAuthToken()).toBe("access-1");
      expect(state.athleteProfile?.coachId).toBe("coach-real");
      expect(state.athleteProfile?.onboardingCompleted).toBe(true);
    });

    it("sucesso com role coach: não define athleteProfile explícito, signIn monta o default de coach", async () => {
      loginMock.mockResolvedValue({
        accessToken: "access-1",
        refreshToken: "refresh-1",
        user: {
          id: "coach-1",
          email: "personal@ironforge.test",
          displayName: "Amanda Personal",
          avatarUrl: null,
          coachId: null,
          athleteId: null,
          createdAt: "2026-01-01T00:00:00.000Z",
        },
      });

      await useAuthStore
        .getState()
        .loginWithPassword("personal@ironforge.test", "senha-123", "coach");

      const state = useAuthStore.getState();
      expect(state.role).toBe("coach");
      expect(state.athleteProfile?.coachId).toBeNull();
      expect(state.hasCompletedOnboarding).toBe(true);
    });

    it("401: lança mensagem de credenciais inválidas e não altera o estado", async () => {
      loginMock.mockRejectedValue(new ApiError("Não autorizado", 401, "UNAUTHORIZED"));

      await expect(
        useAuthStore.getState().loginWithPassword("aluno@ironforge.test", "errada", "athlete"),
      ).rejects.toThrow("E-mail ou senha inválidos.");
      expect(useAuthStore.getState().isAuthenticated).toBe(false);
    });

    it("falha de rede: lança mensagem de conexão", async () => {
      loginMock.mockRejectedValue(new Error("Network request failed"));

      await expect(
        useAuthStore.getState().loginWithPassword("aluno@ironforge.test", "senha-123", "athlete"),
      ).rejects.toThrow("Não foi possível entrar agora. Verifique sua conexão.");
    });
  });

  describe("handler global de 401", () => {
    const originalFetch = global.fetch;

    afterEach(() => {
      global.fetch = originalFetch;
    });

    it("qualquer chamada à API que responda 401 derruba a sessão via signOut", async () => {
      await useAuthStore.getState().signIn(BASE_USER, TOKENS);
      global.fetch = jest.fn().mockResolvedValue({
        ok: false,
        status: 401,
        json: async () => ({ message: "Token expirado" }),
      }) as unknown as typeof fetch;

      await expect(apiRequest("/plans")).rejects.toThrow(ApiError);

      expect(useAuthStore.getState().isAuthenticated).toBe(false);
      expect(getApiAuthToken()).toBeNull();
    });
  });

  describe("onRehydrateStorage", () => {
    afterEach(async () => {
      await AsyncStorage.removeItem(STORAGE_KEYS.auth);
    });

    it("com token persistido: registra o token na API e valida a sessão", async () => {
      fetchMeMock.mockResolvedValue({
        id: "user-1",
        email: "aluno@ironforge.test",
        displayName: "Bruno Atualizado",
        avatarUrl: null,
        coachId: "coach-amanda",
        athleteId: "athlete-1",
        createdAt: "2026-01-01T00:00:00.000Z",
      });
      await SecureStore.setItemAsync("ironforge.access-token", "persisted-token");
      await SecureStore.setItemAsync("ironforge.refresh-token", "persisted-refresh-token");
      await AsyncStorage.setItem(
        STORAGE_KEYS.auth,
        JSON.stringify({ state: { user: BASE_USER, isAuthenticated: true }, version: 1 }),
      );

      await useAuthStore.persist.rehydrate();
      await whenTokensRestored();

      expect(getApiAuthToken()).toBe("persisted-token");
      expect(fetchMeMock).toHaveBeenCalledTimes(1);
    });

    it("v1 migration clears the invented coach id and keeps the session", async () => {
      fetchMeMock.mockRejectedValue(new Error("Network request failed"));
      await SecureStore.setItemAsync("ironforge.access-token", "persisted-token");
      await SecureStore.setItemAsync("ironforge.refresh-token", "persisted-refresh-token");
      await AsyncStorage.setItem(
        STORAGE_KEYS.auth,
        JSON.stringify({
          state: {
            user: BASE_USER,
            role: "athlete",
            isAuthenticated: true,
            hasCompletedOnboarding: true,
            athleteProfile: {
              userId: "user-1",
              coachId: "coach-amanda",
              onboardingCompleted: true,
            },
          },
          version: 1,
        }),
      );

      await useAuthStore.persist.rehydrate();
      await whenTokensRestored();

      const state = useAuthStore.getState();
      expect(state.isAuthenticated).toBe(true);
      expect(state.user?.id).toBe("user-1");
      expect(state.athleteProfile?.coachId).toBeNull();
    });

    it("sem token persistido: limpa o token da API e não valida sessão", async () => {
      await AsyncStorage.setItem(
        STORAGE_KEYS.auth,
        JSON.stringify({ state: { isAuthenticated: false }, version: 1 }),
      );

      await useAuthStore.persist.rehydrate();
      await whenTokensRestored();

      expect(getApiAuthToken()).toBeNull();
      expect(fetchMeMock).not.toHaveBeenCalled();
    });
  });
});
