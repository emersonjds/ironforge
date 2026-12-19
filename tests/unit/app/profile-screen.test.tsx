import ProfileScreen from "@app/(app)/profile";
import type { CoachPayment, OwnAthleteProfile } from "@entities/athlete";
import type { PersonalRecordEntry, WeekSummary } from "@entities/load-history";
import { useAuthStore } from "@features/auth/store";
import { Alert, Share } from "react-native";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { isDisabled, press, screenText, textOf } from "../../support/screen";

jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);
jest.mock("react-native-reanimated", () => require("react-native-reanimated/mock"));
jest.mock(
  "react-native-safe-area-context",
  () => require("react-native-safe-area-context/jest/mock").default,
);
jest.mock("expo-router", () => ({ router: { push: jest.fn(), replace: jest.fn() } }));

interface QueryState<T> {
  data: T | undefined;
  isLoading: boolean;
  isError: boolean;
  refetch: jest.Mock;
}
const query = <T,>(): QueryState<T> => ({
  data: undefined,
  isLoading: false,
  isError: false,
  refetch: jest.fn(),
});

const mockSessionsCount = query<number>();
const mockRecords = query<PersonalRecordEntry[]>();
const mockSummary = query<WeekSummary[]>();
const mockPayment = query<CoachPayment | null>();
const mockOwnProfile = query<OwnAthleteProfile>();
const mockUpdatePreferences = { mutate: jest.fn() };
const mockGuard = { syncing: false, signOut: jest.fn() };

jest.mock("@entities/session", () => ({ useSessionsCount: () => mockSessionsCount }));
jest.mock("@entities/load-history", () => ({
  ...jest.requireActual("@entities/load-history"),
  usePersonalRecords: () => mockRecords,
  useLoadHistorySummary: () => mockSummary,
}));
jest.mock("@entities/athlete", () => ({
  ...jest.requireActual("@entities/athlete"),
  useCoachPayment: () => mockPayment,
  useOwnAthleteProfile: () => mockOwnProfile,
  useUpdateOwnPreferences: () => mockUpdatePreferences,
}));
jest.mock("@entities/exercise", () => ({
  useExercises: () => ({
    data: jest.requireActual("@entities/exercise/catalog").EXERCISE_CATALOG,
    isLoading: false,
  }),
}));
jest.mock("@features/auth/sign-out-guard", () => ({ useSignOutWithSyncGuard: () => mockGuard }));

const PAYMENT: CoachPayment = {
  coachDisplayName: "Carla Coach",
  pixKey: "carla@pix.com",
  pixKeyType: "email",
  monthlyPriceCents: 25000,
  paymentNotes: "Vence todo dia 5",
};

const renderProfile = async (): Promise<ReactTestRenderer> => {
  let renderer: ReactTestRenderer | undefined;
  await act(async () => {
    renderer = create(<ProfileScreen />);
  });
  if (!renderer) throw new Error("profile did not render");
  return renderer;
};

describe("ProfileScreen", () => {
  let alertSpy: jest.SpyInstance;

  beforeEach(() => {
    for (const state of [
      mockSessionsCount,
      mockRecords,
      mockSummary,
      mockPayment,
      mockOwnProfile,
    ]) {
      Object.assign(state, { data: undefined, isLoading: false, isError: false });
    }
    mockGuard.syncing = false;
    useAuthStore.setState({ user: null, athleteProfile: null });
    jest.clearAllMocks();
    alertSpy = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
  });

  it("offers a retry for stats, record and billing when they cannot load", async () => {
    mockSessionsCount.isError = true;
    mockRecords.isError = true;
    mockPayment.isError = true;
    const renderer = await renderProfile();

    expect(screenText(renderer)).toContain("Não foi possível carregar suas estatísticas");
    expect(screenText(renderer)).toContain("Não foi possível carregar seu recorde");
    expect(screenText(renderer)).toContain("Não foi possível carregar a cobrança");
    const retries = renderer.root.findAll(
      (node) =>
        typeof node.type !== "string" &&
        typeof node.props.onPress === "function" &&
        node.props.label === "Tentar de novo",
    );
    for (const retry of retries) await act(async () => retry.props.onPress?.());
    expect(mockSessionsCount.refetch).toHaveBeenCalled();
    expect(mockSummary.refetch).toHaveBeenCalled();
    expect(mockRecords.refetch).toHaveBeenCalledTimes(2);
    expect(mockPayment.refetch).toHaveBeenCalled();
  });

  it("shows spinners while everything loads", async () => {
    mockSummary.isLoading = true;
    mockRecords.isLoading = true;
    mockPayment.isLoading = true;
    const renderer = await renderProfile();

    expect(screenText(renderer)).not.toContain("Treinos");
    expect(screenText(renderer)).not.toContain("Sem cobrança configurada.");
  });

  it("starts empty for a new student without coach billing", async () => {
    mockPayment.data = null;
    const renderer = await renderProfile();

    expect(screenText(renderer)).toContain("Nenhum recorde ainda");
    expect(screenText(renderer)).toContain("Sem cobrança configurada.");
    expect(screenText(renderer)).toContain("0.0t");
    expect(screenText(renderer)).toContain("—");
    expect(screenText(renderer)).toContain("KG");
  });

  it("shows the student, stats, record, coach and Pix billing", async () => {
    useAuthStore.setState({
      user: {
        id: "user-1",
        email: "ana@example.com",
        displayName: "Ana Souza",
        avatarUrl: null,
        createdAt: "2026-01-10T00:00:00.000Z",
      },
      athleteProfile: {
        userId: "user-1",
        coachId: "coach-1",
        goal: "strength",
        experienceLevel: "advanced",
        unitSystem: "lb",
        bodyweightKg: null,
        restrictions: [],
        videoPerformerPref: "any",
        onboardingCompleted: true,
      },
    });
    mockSessionsCount.data = 14;
    mockRecords.data = [
      { exerciseId: "ex-bench-barbell", weight: 80, reps: 5, performedAt: "2026-12-01" },
      { exerciseId: "ex-unknown", weight: 120, reps: 3, performedAt: "2026-12-02" },
    ];
    mockSummary.data = [
      { weekStart: "2026-11-24", totalVolume: 3000, maxWeight: 80 },
      { weekStart: "2026-12-01", totalVolume: 0, maxWeight: 0 },
    ];
    mockPayment.data = PAYMENT;
    const shareSpy = jest.spyOn(Share, "share").mockResolvedValue({ action: "sharedAction" });
    const renderer = await renderProfile();
    const text = screenText(renderer);

    expect(text).toContain("Ana Souza");
    expect(text).toContain("14");
    expect(text).toContain("3.0t");
    expect(text).toContain("120");
    expect(text).toContain("Exercício · 3 reps");
    expect(text).toContain("Carla Coach");
    expect(text).toContain("E-mail");
    expect(text).toContain("Vence todo dia 5");
    expect(text).toContain("Força pura");
    expect(text).toContain("Avançado");
    expect(text).toContain("LB");

    await press(renderer, "Copiar chave Pix");
    expect(shareSpy).toHaveBeenCalledWith({ message: "carla@pix.com" });
    await press(renderer, "Falar");
    await press(renderer, "Editar Perfil");
    expect(alertSpy).toHaveBeenCalledWith("Editar Perfil", "Em breve.");
  });

  it("warns when the Pix key cannot be shared", async () => {
    mockPayment.data = {
      ...PAYMENT,
      pixKeyType: null,
      monthlyPriceCents: null,
      paymentNotes: null,
    };
    jest.spyOn(Share, "share").mockRejectedValue(new Error("no share"));
    const renderer = await renderProfile();

    await press(renderer, "Copiar chave Pix");
    expect(alertSpy).toHaveBeenCalledWith("Não foi possível compartilhar a chave Pix");
  });

  it("confirms before signing out and locks the button while syncing", async () => {
    const renderer = await renderProfile();

    await press(renderer, "Sair da conta");
    const buttons = alertSpy.mock.calls[0][2];
    await act(async () => buttons[1].onPress());
    expect(mockGuard.signOut).toHaveBeenCalled();

    mockGuard.syncing = true;
    const syncing = await renderProfile();
    expect(isDisabled(syncing, "Sair da conta")).toBe(true);
  });

  describe("demo video preferences", () => {
    const OWN_PROFILE: OwnAthleteProfile = {
      goal: "hypertrophy",
      experienceLevel: "intermediate",
      unitSystem: "kg",
      gender: null,
      videoPerformerPref: "same",
      onboardingCompleted: true,
    };

    it("keeps the options locked while the profile loads", async () => {
      mockOwnProfile.isLoading = true;
      const renderer = await renderProfile();

      expect(screenText(renderer)).toContain("Vídeos de demonstração");
      expect(isDisabled(renderer, "Feminino")).toBe(true);
      expect(isDisabled(renderer, "Tanto faz")).toBe(true);
    });

    it("explains that same-gender videos need a gender and saves the picked gender", async () => {
      mockOwnProfile.data = OWN_PROFILE;
      const renderer = await renderProfile();

      expect(isDisabled(renderer, "Pessoas do mesmo sexo")).toBe(true);
      expect(screenText(renderer)).toContain("Informe o sexo para usar esta opção.");
      const sameOption = renderer.root.findAll(
        (node) =>
          typeof node.type !== "string" &&
          node.props.accessibilityRole === "radio" &&
          textOf(node).trim() === "Pessoas do mesmo sexo",
      )[0];
      expect(sameOption?.props.accessibilityState).toEqual({ checked: true, disabled: true });

      await press(renderer, "Feminino");
      expect(mockUpdatePreferences.mutate).toHaveBeenCalledWith(
        { gender: "female" },
        expect.objectContaining({ onError: expect.any(Function) }),
      );
    });

    it("saves the performer preference and warns with fixed copy when it fails", async () => {
      mockOwnProfile.data = { ...OWN_PROFILE, gender: "male", videoPerformerPref: "any" };
      mockUpdatePreferences.mutate.mockImplementation(
        (_input: unknown, options: { onError: () => void }) => options.onError(),
      );
      const renderer = await renderProfile();

      expect(isDisabled(renderer, "Pessoas do mesmo sexo")).toBe(false);
      await press(renderer, "Pessoas do mesmo sexo");

      expect(mockUpdatePreferences.mutate).toHaveBeenCalledWith(
        { videoPerformerPref: "same" },
        expect.anything(),
      );
      expect(alertSpy).toHaveBeenCalledWith(
        "Não foi possível salvar sua preferência. Tente de novo.",
      );
    });
  });
});
