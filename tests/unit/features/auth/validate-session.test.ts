import { fetchMe } from "@features/auth/api";
import { useAuthStore, validateSession } from "@features/auth/store";
import { clearTokens, getApiAuthToken, saveTokens } from "@shared/lib/api/auth-token";
import { ApiError } from "@shared/lib/api/client";
import type { User } from "@/types/domain";

jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);

jest.mock("@features/auth/api", () => ({
  ...jest.requireActual("@features/auth/api"),
  fetchMe: jest.fn(),
}));

const fetchMeMock = fetchMe as jest.MockedFunction<typeof fetchMe>;

const EXISTING_USER: User = {
  id: "user-1",
  email: "aluno@ironforge.test",
  displayName: "Bruno Aluno",
  avatarUrl: null,
  createdAt: "2026-01-01T00:00:00.000Z",
};

describe("validateSession", () => {
  beforeEach(async () => {
    fetchMeMock.mockReset();
    await saveTokens({ accessToken: "stale-or-valid-token", refreshToken: "refresh-token" });
    useAuthStore.setState({
      user: EXISTING_USER,
      role: "athlete",
      isAuthenticated: true,
      hasCompletedOnboarding: true,
    });
  });

  it("não faz nada quando não há token persistido", async () => {
    await clearTokens();
    useAuthStore.setState({ isAuthenticated: false });

    await validateSession();

    expect(fetchMeMock).not.toHaveBeenCalled();
  });

  it("token válido: mantém a sessão e atualiza o usuário com a resposta da API", async () => {
    fetchMeMock.mockResolvedValue({
      id: "user-1",
      email: "aluno@ironforge.test",
      displayName: "Bruno Aluno Atualizado",
      avatarUrl: null,
      coachId: "coach-1",
      athleteId: "athlete-1",
      createdAt: "2026-01-01T00:00:00.000Z",
    });

    await validateSession();

    const state = useAuthStore.getState();
    expect(state.isAuthenticated).toBe(true);
    expect(getApiAuthToken()).toBe("stale-or-valid-token");
    expect(state.user?.displayName).toBe("Bruno Aluno Atualizado");
  });

  it("refreshes the athlete's coach id from the API", async () => {
    useAuthStore.setState({
      athleteProfile: {
        userId: "user-1",
        coachId: "coach-amanda",
        goal: "hypertrophy",
        experienceLevel: "intermediate",
        unitSystem: "kg",
        bodyweightKg: null,
        restrictions: [],
        videoPerformerPref: "any",
        onboardingCompleted: true,
      },
    });
    fetchMeMock.mockResolvedValue({
      ...EXISTING_USER,
      coachId: "coach-1",
      athleteId: "athlete-1",
    });

    await validateSession();

    expect(useAuthStore.getState().athleteProfile?.coachId).toBe("coach-1");
  });

  it("token inválido (401): derruba a sessão local", async () => {
    fetchMeMock.mockRejectedValue(new ApiError("Não autorizado", 401, "UNAUTHORIZED"));

    await validateSession();

    const state = useAuthStore.getState();
    expect(state.isAuthenticated).toBe(false);
    expect(state.user).toBeNull();
    expect(getApiAuthToken()).toBeNull();
  });

  it("erro transiente (não 401): mantém a sessão local", async () => {
    fetchMeMock.mockRejectedValue(new Error("Network request failed"));

    await validateSession();

    const state = useAuthStore.getState();
    expect(state.isAuthenticated).toBe(true);
    expect(getApiAuthToken()).toBe("stale-or-valid-token");
  });
});
