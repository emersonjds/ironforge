import WorkoutsScreen from "@app/(app)/workouts";
import type { Exercise } from "@entities/exercise";
import { EXERCISE_CATALOG } from "@entities/exercise/catalog";
import type { AssignedPlan, PlanDay } from "@entities/plan";
import { useAuthStore } from "@features/auth/store";
import { router } from "expo-router";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { press, screenText } from "../../support/screen";

jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);
jest.mock(
  "react-native-safe-area-context",
  () => require("react-native-safe-area-context/jest/mock").default,
);
jest.mock("expo-router", () => ({ router: { push: jest.fn() } }));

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
const mockExercises: { data: Exercise[] | undefined; isLoading: boolean } = {
  data: undefined,
  isLoading: false,
};

jest.mock("@entities/plan", () => ({
  ...jest.requireActual("@entities/plan"),
  useAssignments: () => mockAssignments,
}));
jest.mock("@entities/exercise", () => ({ useExercises: () => mockExercises }));

const DAY: PlanDay = {
  id: "day-a",
  slotLabel: "A",
  slotIndex: 0,
  name: "Peito e tríceps",
  targetDaysOfWeek: [1],
  exercises: [
    {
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
    },
  ],
};

const UNKNOWN_EXERCISE_DAY: PlanDay = {
  ...DAY,
  id: "day-b",
  slotLabel: "B",
  name: "Livre",
  exercises: [{ ...DAY.exercises[0]!, id: "pe-2", exerciseId: "ex-unknown", targetSets: 4 }],
};

const PLAN: AssignedPlan = {
  id: "plan-1",
  athleteId: "user-1",
  coachId: null,
  templateId: null,
  name: "Hipertrofia",
  weeks: 8,
  startDate: "2026-12-01",
  status: "active",
  days: [DAY, UNKNOWN_EXERCISE_DAY],
  weekConfigs: [],
  weekVisibility: "all",
  coachNotes: null,
  version: 1,
  deletedAt: null,
  createdAt: "2026-12-01T00:00:00.000Z",
  syncedAt: null,
};

const renderWorkouts = async (): Promise<ReactTestRenderer> => {
  let renderer: ReactTestRenderer | undefined;
  await act(async () => {
    renderer = create(<WorkoutsScreen />);
  });
  if (!renderer) throw new Error("workouts did not render");
  return renderer;
};

describe("WorkoutsScreen", () => {
  beforeEach(() => {
    Object.assign(mockAssignments, { data: undefined, isLoading: false, isError: false });
    Object.assign(mockExercises, { data: EXERCISE_CATALOG, isLoading: false });
    useAuthStore.setState({ user: null });
    jest.clearAllMocks();
  });

  it("shows a spinner while exercises load", async () => {
    mockExercises.isLoading = true;
    const renderer = await renderWorkouts();
    expect(screenText(renderer)).toBe("IRONFORGESeu Plano");
  });

  it("offers a retry when the plan cannot load", async () => {
    mockAssignments.isError = true;
    const renderer = await renderWorkouts();
    expect(screenText(renderer)).toContain("Não foi possível carregar seu plano");
    await press(renderer, "Tentar de novo");
    expect(mockAssignments.refetch).toHaveBeenCalled();
  });

  it("says the coach has not sent a plan yet", async () => {
    const renderer = await renderWorkouts();
    expect(screenText(renderer)).toContain("Nenhum plano ativo");
  });

  it("lists each day with its muscles and set count, and opens the preview", async () => {
    mockAssignments.data = [PLAN];
    const renderer = await renderWorkouts();
    const text = screenText(renderer);
    expect(text).toContain("Hipertrofia · 8 semanas");
    expect(text).toContain("Peito");
    expect(text).toContain("1 exercícios · 3 séries");
    expect(text).toContain("1 exercícios · 4 séries");

    await press(renderer, "Treino Livre, 1 exercícios");
    expect(router.push).toHaveBeenCalledWith({
      pathname: "/(workout)/preview",
      params: { dayId: "day-b" },
    });
  });

  it("lists the days without a muscle summary while the catalog is missing", async () => {
    mockAssignments.data = [PLAN];
    mockExercises.data = undefined;
    const renderer = await renderWorkouts();
    expect(screenText(renderer)).not.toContain("Peito ·");
    expect(screenText(renderer)).toContain("Peito e tríceps");
  });

  it("opens the profile from the avatar", async () => {
    useAuthStore.setState({
      user: {
        id: "user-1",
        email: "ana@example.com",
        displayName: "Ana",
        avatarUrl: "https://example.com/a.png",
        createdAt: "2026-12-01T00:00:00.000Z",
      },
    });
    const renderer = await renderWorkouts();
    await press(renderer, "Abrir perfil");
    expect(router.push).toHaveBeenCalledWith("/(app)/profile");
  });
});
