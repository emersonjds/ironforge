import DashboardScreen from "@app/(app)/index";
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
jest.mock("react-native-reanimated", () => require("react-native-reanimated/mock"));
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
jest.mock("@features/workout/store", () => ({ reconcileActiveSession: jest.fn() }));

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
    DAY,
    {
      ...DAY,
      id: "day-b",
      slotLabel: "B",
      slotIndex: 1,
      name: "Costas e bíceps",
      targetDaysOfWeek: [],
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

const renderHome = async (): Promise<ReactTestRenderer> => {
  let renderer: ReactTestRenderer | undefined;
  await act(async () => {
    renderer = create(<DashboardScreen />);
  });
  if (!renderer) throw new Error("home did not render");
  return renderer;
};

describe("DashboardScreen", () => {
  beforeEach(() => {
    Object.assign(mockAssignments, { data: undefined, isLoading: false, isError: false });
    Object.assign(mockExercises, { data: EXERCISE_CATALOG, isLoading: false });
    useAuthStore.setState({ user: null });
    jest.clearAllMocks();
  });

  it("offers a retry when the plan cannot load", async () => {
    mockAssignments.isError = true;
    const renderer = await renderHome();

    expect(screenText(renderer)).toContain("Não foi possível carregar seu treino");
    await press(renderer, "Tentar de novo");
    expect(mockAssignments.refetch).toHaveBeenCalled();
  });

  it("says the coach has not sent a plan yet", async () => {
    mockAssignments.data = [];
    const renderer = await renderHome();

    expect(screenText(renderer)).toContain("Nenhum plano ativo");
    expect(screenText(renderer)).toContain("Atleta");
  });

  it("shows only a spinner for the plan while it loads", async () => {
    mockAssignments.isLoading = true;
    const renderer = await renderHome();

    expect(screenText(renderer)).not.toContain("INICIAR TREINO");
    expect(screenText(renderer)).not.toContain("Nenhum plano ativo");
  });

  it("starts today's workout from the hero card", async () => {
    mockAssignments.data = [PLAN];
    const renderer = await renderHome();

    expect(screenText(renderer)).toContain("Peito e tríceps");
    expect(screenText(renderer)).toContain("1 exercícios · ~9 min");
    await press(renderer, "INICIAR TREINO");
    expect(router.push).toHaveBeenCalledWith({
      pathname: "/(workout)/preview",
      params: { dayId: "day-a" },
    });

    await press(renderer, "Ver treino Costas e bíceps");
    expect(router.push).toHaveBeenCalledWith({
      pathname: "/(workout)/preview",
      params: { dayId: "day-b" },
    });
    await press(renderer, "Ver agenda");
    expect(router.push).toHaveBeenCalledWith("/(app)/workouts");
  });

  it("greets the student by first name and opens the profile", async () => {
    useAuthStore.setState({
      user: {
        id: "user-1",
        email: "ana@example.com",
        displayName: "Ana Souza",
        avatarUrl: null,
        createdAt: "2026-12-01T00:00:00.000Z",
      },
    });
    mockAssignments.data = [];
    const renderer = await renderHome();

    expect(screenText(renderer)).toContain("Ana");
    expect(screenText(renderer)).not.toContain("Atleta");
  });

  it("ticks a supplement and opens a day of the week strip", async () => {
    mockAssignments.data = [];
    const renderer = await renderHome();
    const byLabelPrefix = (prefix: string) =>
      renderer.root.findAll(
        (node) =>
          typeof node.type !== "string" &&
          typeof node.props.onPress === "function" &&
          String(node.props.accessibilityLabel ?? "").startsWith(prefix),
      )[0];

    const firstSupplement = renderer.root.findAll(
      (node) => typeof node.type !== "string" && node.props.accessibilityRole === "checkbox",
    )[0];
    const stateBefore = firstSupplement?.props.accessibilityState;
    await act(async () => firstSupplement?.props.onPress?.());
    const supplementAfter = renderer.root.findAll(
      (node) => typeof node.type !== "string" && node.props.accessibilityRole === "checkbox",
    )[0];
    expect(supplementAfter?.props.accessibilityState).not.toEqual(stateBefore);

    await act(async () => byLabelPrefix("Ver treino de ")?.props.onPress?.());
    expect(screenText(renderer)).toMatch(/feira|sábado|domingo/);
  });
});
