import ProgressScreen from "@app/(app)/progress";
import type { Measurement } from "@entities/athlete";
import type { PersonalRecordEntry, WeekSummary } from "@entities/load-history";
import type { Session } from "@entities/session";
import { useAuthStore } from "@features/auth/store";
import { router } from "expo-router";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { press, screenText } from "../../support/screen";

jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);
jest.mock("react-native-reanimated", () => require("react-native-reanimated/mock"));
jest.mock(
  "react-native-safe-area-context",
  () => require("react-native-safe-area-context/jest/mock").default,
);
jest.mock("expo-router", () => ({ router: { push: jest.fn() } }));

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

const mockMeasurements = query<Measurement[]>();
const mockSessions = query<Session[]>();
const mockSummary = query<WeekSummary[]>();
const mockRecords = query<PersonalRecordEntry[]>();

jest.mock("@entities/athlete", () => ({
  ...jest.requireActual("@entities/athlete"),
  useMeasurements: () => mockMeasurements,
}));
jest.mock("@entities/session", () => ({
  ...jest.requireActual("@entities/session"),
  useConsistencySessions: () => mockSessions,
}));
jest.mock("@entities/load-history", () => ({
  ...jest.requireActual("@entities/load-history"),
  usePersonalRecords: () => mockRecords,
  useLoadHistorySummary: () => mockSummary,
}));
jest.mock("@entities/exercise", () => ({
  useExercises: () => ({
    data: jest.requireActual("@entities/exercise/catalog").EXERCISE_CATALOG,
    isLoading: false,
  }),
}));
jest.mock("@features/progress", () => ({ ProgressPhotosCard: () => null }));

const measurement = (measuredAt: string, weightKg: number | null): Measurement => ({
  id: measuredAt,
  athleteId: "user-1",
  recordedBy: "coach-1",
  measuredAt,
  weightKg,
  bodyFatPercent: null,
  chestCm: null,
  waistCm: null,
  hipCm: null,
  rightArmCm: null,
  leftArmCm: null,
  rightThighCm: null,
  leftThighCm: null,
  calfCm: null,
  notes: null,
  version: 1,
  createdAt: measuredAt,
  updatedAt: measuredAt,
});

const renderProgress = async (): Promise<ReactTestRenderer> => {
  let renderer: ReactTestRenderer | undefined;
  await act(async () => {
    renderer = create(<ProgressScreen />);
  });
  if (!renderer) throw new Error("progress did not render");
  return renderer;
};

const pressAll = async (renderer: ReactTestRenderer, label: string): Promise<void> => {
  const targets = renderer.root.findAll(
    (node) =>
      typeof node.type !== "string" &&
      typeof node.props.onPress === "function" &&
      node.props.label === label,
  );
  for (const target of targets) await act(async () => target.props.onPress?.());
};

describe("ProgressScreen", () => {
  beforeEach(() => {
    for (const state of [mockMeasurements, mockSessions, mockSummary, mockRecords]) {
      Object.assign(state, { data: undefined, isLoading: false, isError: false });
    }
    jest.clearAllMocks();
  });

  it("offers a retry on every card that cannot load", async () => {
    for (const state of [mockMeasurements, mockSessions, mockSummary, mockRecords])
      state.isError = true;
    const renderer = await renderProgress();
    const text = screenText(renderer);

    expect(text).toContain("Não foi possível carregar seu peso");
    expect(text).toContain("Não foi possível carregar seu histórico");
    expect(text).toContain("Não foi possível carregar seu volume");
    expect(text).toContain("Não foi possível carregar seus recordes");
    await pressAll(renderer, "Tentar de novo");
    for (const state of [mockMeasurements, mockSessions, mockSummary, mockRecords]) {
      expect(state.refetch).toHaveBeenCalled();
    }
  });

  it("shows spinners while the cards load", async () => {
    for (const state of [mockMeasurements, mockSessions, mockSummary, mockRecords])
      state.isLoading = true;
    const renderer = await renderProgress();

    expect(screenText(renderer)).not.toContain("menos");
    expect(screenText(renderer)).not.toContain("Sem medidas registradas");
  });

  it("explains what each empty card is waiting for", async () => {
    useAuthStore.setState({
      user: {
        id: "user-1",
        email: "ana@example.com",
        displayName: "Ana",
        avatarUrl: "https://cdn/ana.jpg",
        createdAt: "2026-12-01T00:00:00.000Z",
      },
    });
    const renderer = await renderProgress();
    const text = screenText(renderer);

    expect(text).toContain("Sem medidas registradas");
    expect(text).toContain("Sem histórico de treino ainda");
    expect(text).toContain("Nenhum recorde registrado ainda");
    expect(text).toContain("menos");
    await press(renderer, "Abrir perfil");
    expect(router.push).toHaveBeenCalledWith("/(app)/profile");
  });

  it("charts weight loss, volume gain and the newest records first", async () => {
    mockMeasurements.data = [
      measurement("2026-12-01T12:00:00.000Z", 80),
      measurement("2026-11-01T12:00:00.000Z", 82.5),
      measurement("2026-11-15T12:00:00.000Z", null),
    ];
    mockSessions.data = [
      {
        id: "s-1",
        athleteId: "user-1",
        assignedPlanId: null,
        planDayId: null,
        startedAt: new Date().toISOString(),
        endedAt: new Date().toISOString(),
        bodyweightKg: null,
        perceivedFatigue: null,
        notes: null,
        syncedAt: null,
      },
    ];
    mockSummary.data = [
      { weekStart: "2026-11-24T12:00:00.000Z", totalVolume: 2000, maxWeight: 60 },
      { weekStart: "2026-12-01T12:00:00.000Z", totalVolume: 3500, maxWeight: 80 },
    ];
    mockRecords.data = [
      { exerciseId: "ex-unknown", weight: 100, reps: 1, performedAt: "2026-11-01T12:00:00.000Z" },
      {
        exerciseId: "ex-bench-barbell",
        weight: 90,
        reps: 4,
        performedAt: "2026-12-02T12:00:00.000Z",
      },
    ];
    const renderer = await renderProgress();
    const text = screenText(renderer);

    expect(text).toContain("80.0");
    expect(text).toContain("-2.5kg");
    expect(text).toContain("3.5t");
    expect(text).toContain("+1.5t");
    expect(text).toContain("1 rep ·");
    expect(text).toContain("4 reps ·");
    expect(text.indexOf("Supino reto")).toBeLessThan(text.indexOf("Exercício"));
  });

  it("shows a single weigh-in and a falling week without a trend from nothing", async () => {
    mockMeasurements.data = [measurement("2026-12-01T12:00:00.000Z", 70)];
    mockSummary.data = [
      { weekStart: "2026-11-24T12:00:00.000Z", totalVolume: 4000, maxWeight: 60 },
      { weekStart: "2026-12-01T12:00:00.000Z", totalVolume: 1000, maxWeight: 80 },
    ];
    const renderer = await renderProgress();
    const text = screenText(renderer);

    expect(text).toContain("70.0");
    expect(text).not.toContain("kg+");
    expect(text).toContain("-3.0t");
  });

  it("opens the load evolution of a record's exercise", async () => {
    mockRecords.data = [
      {
        exerciseId: "ex-bench-barbell",
        weight: 90,
        reps: 4,
        performedAt: "2026-12-02T12:00:00.000Z",
      },
    ];
    const renderer = await renderProgress();

    expect(screenText(renderer)).toContain("Toque em um exercício para ver a evolução de carga");
    await press(renderer, "Ver evolução de Supino reto");
    expect(router.push).toHaveBeenCalledWith("/exercise-progress/ex-bench-barbell");
  });
});
