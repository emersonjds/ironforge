import type { Exercise } from "@entities/exercise";
import { EXERCISE_CATALOG } from "@entities/exercise/catalog";
import type { AssignedPlan, PlanExercise } from "@entities/plan";
import type { Session } from "@entities/session";
import { WorkoutPreviewScreen } from "@features/workout/screens/workout-preview-screen";
import { useActiveSessionStore } from "@features/workout/store";
import { STORAGE_KEYS } from "@lib/storage/keys";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { router } from "expo-router";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { press, screenText } from "../../../support/screen";

jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);
jest.mock("react-native-reanimated", () => require("react-native-reanimated/mock"));
jest.mock(
  "react-native-safe-area-context",
  () => require("react-native-safe-area-context/jest/mock").default,
);

const mockParams: { dayId?: string } = {};
jest.mock("expo-router", () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn() },
  useLocalSearchParams: () => mockParams,
}));

const mockAssignments: {
  data: AssignedPlan[] | undefined;
  isLoading: boolean;
  isError: boolean;
  refetch: jest.Mock;
} = {
  data: undefined,
  isLoading: false,
  isError: false,
  refetch: jest.fn(),
};
const mockExercises: {
  data: Exercise[] | undefined;
  isLoading: boolean;
  isError: boolean;
  refetch: jest.Mock;
} = {
  data: undefined,
  isLoading: false,
  isError: false,
  refetch: jest.fn(),
};

jest.mock("@entities/plan", () => ({
  ...jest.requireActual("@entities/plan"),
  useAssignments: () => mockAssignments,
}));
jest.mock("@entities/exercise", () => ({ useExercises: () => mockExercises }));
const mockSyncedSessions: { data: Session[] | undefined; isLoading: boolean } = {
  data: undefined,
  isLoading: false,
};
jest.mock("@entities/session", () => ({
  ...jest.requireActual("@entities/session"),
  useConsistencySessions: () => mockSyncedSessions,
}));

const planExercise = (overrides: Partial<PlanExercise>): PlanExercise => ({
  id: "pe-1",
  exerciseId: "ex-bench-barbell",
  order: 0,
  targetSets: 3,
  repRangeMin: 6,
  repRangeMax: 10,
  restSeconds: 120,
  targetRir: 2,
  isSupersetWith: null,
  coachNote: null,
  ...overrides,
});

const PLAN: AssignedPlan = {
  id: "plan-1",
  athleteId: "user-1",
  coachId: null,
  templateId: null,
  name: "Hipertrofia",
  weeks: 8,
  startDate: "2026-12-01",
  status: "active",
  days: [
    {
      id: "day-a",
      slotLabel: "A",
      slotIndex: 0,
      name: "Peito e tríceps",
      targetDaysOfWeek: [],
      exercises: [
        planExercise({ isSupersetWith: "pe-2", coachNote: "Desça devagar" }),
        planExercise({ id: "pe-2", exerciseId: "ex-incline-db", order: 1, isSupersetWith: "pe-1" }),
        planExercise({ id: "pe-3", exerciseId: "ex-missing", order: 2 }),
      ],
    },
    {
      id: "day-b",
      slotLabel: "B",
      slotIndex: 1,
      name: "Costas e bíceps",
      targetDaysOfWeek: [],
      exercises: [planExercise({ id: "pe-4" })],
    },
  ],
  weekConfigs: [],
  weekVisibility: "all",
  coachNotes: null,
  version: 1,
  deletedAt: null,
  createdAt: "2026-12-01T00:00:00.000Z",
  syncedAt: null,
};

const renderPreview = async (): Promise<ReactTestRenderer> => {
  let renderer: ReactTestRenderer | undefined;
  await act(async () => {
    renderer = create(<WorkoutPreviewScreen />);
  });
  if (!renderer) throw new Error("preview did not render");
  return renderer;
};

describe("WorkoutPreviewScreen", () => {
  beforeEach(async () => {
    Object.assign(mockAssignments, { data: [PLAN], isLoading: false, isError: false });
    Object.assign(mockExercises, { data: EXERCISE_CATALOG, isLoading: false, isError: false });
    Object.assign(mockSyncedSessions, { data: undefined, isLoading: false });
    delete mockParams.dayId;
    useActiveSessionStore.setState({ session: null, planDay: null });
    await AsyncStorage.clear();
    jest.clearAllMocks();
  });

  it("shows this week's periodization only when the coach set it", async () => {
    const today = new Date();
    const localToday = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
    const week1 = { weekNumber: 1, volumeMultiplier: 1.1, rir: null, intensityNote: null };
    mockAssignments.data = [{ ...PLAN, startDate: localToday, weekConfigs: [week1] }];
    const renderer = await renderPreview();

    expect(screenText(renderer)).toContain("Semana 1 · Volume 110%");

    mockAssignments.data = [PLAN];
    const withoutConfig = await renderPreview();

    expect(screenText(withoutConfig)).not.toContain("Volume 110%");
  });

  it("offers a retry when the plan or the exercises cannot load", async () => {
    mockExercises.isError = true;
    const renderer = await renderPreview();

    expect(screenText(renderer)).toContain("Não foi possível carregar seu treino");
    await press(renderer, "Tentar de novo");
    expect(mockAssignments.refetch).toHaveBeenCalled();
    expect(mockExercises.refetch).toHaveBeenCalled();
  });

  it("shows only a spinner while loading", async () => {
    mockAssignments.isLoading = true;
    const renderer = await renderPreview();

    expect(screenText(renderer)).toBe("");
  });

  it("says the coach has not sent a plan yet", async () => {
    mockAssignments.data = [];
    const renderer = await renderPreview();

    expect(screenText(renderer)).toContain("Nenhum plano ativo");
  });

  it("waits for the history only when no day was chosen", async () => {
    mockSyncedSessions.isLoading = true;
    expect(screenText(await renderPreview())).toBe("");

    mockParams.dayId = "day-b";
    expect(screenText(await renderPreview())).toContain("Costas e bíceps");
  });

  it("previews the day after the last session kept by the API", async () => {
    mockSyncedSessions.data = [
      {
        id: "session-1",
        athleteId: "user-1",
        assignedPlanId: "plan-1",
        planDayId: "day-a",
        startedAt: "2026-12-01T10:00:00.000Z",
        endedAt: "2026-12-01T11:00:00.000Z",
        bodyweightKg: null,
        perceivedFatigue: null,
        notes: null,
        syncedAt: null,
      },
    ];
    const renderer = await renderPreview();

    expect(screenText(renderer)).toContain("Costas e bíceps");
  });

  it("previews the next day, hints the sheet and opens an exercise", async () => {
    const renderer = await renderPreview();
    const text = screenText(renderer);

    expect(text).toContain("Peito e tríceps");
    expect(text).toContain("3 exercícios");
    expect(text).toContain("9 séries");
    expect(text).toContain("~25 min");
    expect(text).toContain("superset");
    expect(text).toContain("TOQUE NO EXERCÍCIO PARA VER A EXECUÇÃO");

    await press(renderer, "Exercício, 3 séries de 6 a 10 repetições. Ver execução.");
    expect(router.push).not.toHaveBeenCalled();

    const bench = renderer.root.findAll(
      (node) =>
        typeof node.type !== "string" &&
        String(node.props.accessibilityLabel ?? "").endsWith("Ver execução."),
    )[0];
    await act(async () => bench?.props.onPress?.());
    expect(router.push).toHaveBeenCalledWith({
      pathname: "/(workout)/exercise/[planExerciseId]",
      params: expect.objectContaining({
        planExerciseId: "pe-1",
        coachNote: "Desça devagar",
        targetSets: "3",
      }),
    });
    expect(screenText(renderer)).not.toContain("TOQUE NO EXERCÍCIO");
    expect(await AsyncStorage.getItem(STORAGE_KEYS.hasOpenedExerciseSheet)).toBe("1");
  });

  it("starts the chosen day once and resumes it without restarting", async () => {
    mockParams.dayId = "day-b";
    const renderer = await renderPreview();

    expect(screenText(renderer)).toContain("Costas e bíceps");
    await press(renderer, "► INICIAR TREINO");
    expect(useActiveSessionStore.getState().session?.planDayId).toBe("day-b");
    expect(router.replace).toHaveBeenCalledWith("/(workout)/logger");
    const startedId = useActiveSessionStore.getState().session?.id;

    await press(renderer, "► INICIAR TREINO");
    expect(useActiveSessionStore.getState().session?.id).toBe(startedId);
    await press(renderer, "Cancelar");
    expect(router.back).toHaveBeenCalled();
  });
});
