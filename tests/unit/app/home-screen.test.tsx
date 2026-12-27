import DashboardScreen from "@app/(app)/index";
import type { Exercise } from "@entities/exercise";
import { EXERCISE_CATALOG } from "@entities/exercise/catalog";
import type { AssignedPlan, PlanDay } from "@entities/plan";
import type { Session, SessionWithSets } from "@entities/session";
import { useAuthStore } from "@features/auth/store";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { STORAGE_KEYS } from "@shared/lib/storage/keys";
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
const mockSyncedSessions: { data: Session[] | undefined; isLoading: boolean; isError: boolean } = {
  data: undefined,
  isLoading: false,
  isError: false,
};
jest.mock("@entities/session", () => ({
  ...jest.requireActual("@entities/session"),
  useConsistencySessions: () => mockSyncedSessions,
  useSessionDetail: () => ({ data: undefined, isError: false, refetch: jest.fn() }),
}));
const mockDiet: { data: { name: string } | null | undefined } = { data: undefined };
jest.mock("@entities/diet", () => ({ useOwnDiet: () => mockDiet }));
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

const SESSION: SessionWithSets = {
  id: "session-1",
  athleteId: "user-1",
  assignedPlanId: "plan-1",
  planDayId: "day-a",
  startedAt: "2026-12-01T10:00:00.000Z",
  endedAt: "2026-12-01T11:00:00.000Z",
  bodyweightKg: null,
  notes: null,
  perceivedFatigue: null,
  syncedAt: null,
  sets: [],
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
    mockDiet.data = undefined;
    Object.assign(mockSyncedSessions, { data: undefined, isLoading: false, isError: false });
    useAuthStore.setState({ user: null });
    jest.clearAllMocks();
  });

  it("opens the assigned diet from its shortcut", async () => {
    mockAssignments.data = [];
    mockDiet.data = { name: "Cutting verão" };
    const renderer = await renderHome();

    expect(screenText(renderer)).toContain("Cutting verão");
    await press(renderer, "Sua dieta");
    expect(router.push).toHaveBeenCalledWith("/diet");
  });

  it("says there is no diet yet on the shortcut", async () => {
    mockAssignments.data = [];
    mockDiet.data = null;
    const renderer = await renderHome();

    expect(screenText(renderer)).toContain("Nenhuma dieta ainda");
  });

  it("keeps the diet shortcut quiet while the diet is unknown", async () => {
    mockAssignments.data = [];
    const renderer = await renderHome();

    expect(screenText(renderer)).toContain("Toque para ver");
  });

  afterEach(async () => {
    jest.useRealTimers();
    await AsyncStorage.clear();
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
    expect(screenText(renderer)).toContain("1 exercício · ~9 min");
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

  it("shows this week's periodization on the hero card only when the coach set it", async () => {
    const today = new Date();
    const localToday = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
    const week1 = {
      weekNumber: 1,
      volumeMultiplier: 0.9,
      rir: 2,
      intensityNote: "Semana de deload",
    };
    mockAssignments.data = [{ ...PLAN, startDate: localToday, weekConfigs: [week1] }];
    const renderer = await renderHome();

    expect(screenText(renderer)).toContain("Semana 1 · Volume 90% · RIR 2");
    expect(screenText(renderer)).toContain("Semana de deload");

    mockAssignments.data = [
      { ...PLAN, startDate: localToday, weekConfigs: [{ ...week1, weekNumber: 4 }] },
    ];
    const withoutConfig = await renderHome();

    expect(screenText(withoutConfig)).not.toContain("Volume 90%");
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

  it("shows no hydration, supplements or reminder without a backend for them", async () => {
    mockAssignments.data = [PLAN];
    const renderer = await renderHome();

    const text = screenText(renderer);
    expect(text).not.toContain("Hidratação");
    expect(text).not.toContain("Suplementação");
    expect(text).not.toContain("Lembrete");
  });

  it("counts weekly frequency against the assigned plan's days", async () => {
    mockAssignments.data = [PLAN];
    const renderer = await renderHome();

    expect(screenText(renderer)).toContain("0 de 2 sessões");
  });

  it("uses the singular for a plan of one day", async () => {
    mockAssignments.data = [{ ...PLAN, days: [DAY] }];
    const renderer = await renderHome();

    expect(screenText(renderer)).toContain("0 de 1 sessão");
    expect(screenText(renderer)).not.toContain("sessões");
  });

  it("counts only this week's trained days", async () => {
    jest.useFakeTimers({
      now: new Date("2026-12-16T15:00:00.000Z"),
      doNotFake: [
        "nextTick",
        "setImmediate",
        "clearImmediate",
        "setTimeout",
        "clearTimeout",
        "setInterval",
        "clearInterval",
        "queueMicrotask",
      ],
    });
    const trainedOn = (date: string): SessionWithSets => ({
      ...SESSION,
      id: `session-${date}`,
      startedAt: `${date}T10:00:00.000Z`,
    });
    await AsyncStorage.setItem(
      STORAGE_KEYS.sessionHistory,
      JSON.stringify(
        Object.fromEntries(
          ["2026-12-08", "2026-12-13", "2026-12-14", "2026-12-16"].map((date) => [
            date,
            trainedOn(date),
          ]),
        ),
      ),
    );
    mockAssignments.data = [{ ...PLAN, days: [...PLAN.days, { ...DAY, id: "day-c" }] }];
    const renderer = await renderHome();
    await act(async () => {});

    expect(screenText(renderer)).toContain("2 de 3 sessões");
  });

  it.each([
    ["without an assigned plan", { data: [] }],
    ["while assignments load", { isLoading: true }],
    ["when assignments fail", { isError: true }],
    ["with only a finished plan", { data: [{ ...PLAN, status: "completed" as const }] }],
    ["with a plan of no days", { data: [{ ...PLAN, days: [] }] }],
  ])("hides the weekly frequency count %s", async (_case, assignmentsState) => {
    Object.assign(mockAssignments, assignmentsState);
    const renderer = await renderHome();

    expect(screenText(renderer)).toContain("Frequência Semanal");
    expect(screenText(renderer)).not.toContain("sessões");
  });

  describe("after a reinstall, with nothing stored on the device", () => {
    const syncedNow = (overrides: Partial<Session> = {}): Session => {
      const { sets: _sets, ...session } = SESSION;
      const now = new Date().toISOString();
      return { ...session, startedAt: now, endedAt: now, ...overrides };
    };

    beforeEach(async () => {
      await AsyncStorage.clear();
      mockAssignments.data = [PLAN];
    });

    it("counts the week's sessions kept by the API", async () => {
      mockSyncedSessions.data = [syncedNow()];
      const renderer = await renderHome();

      expect(screenText(renderer)).toContain("1 de 2 sessões");
    });

    it("continues the plan from the last session kept by the API", async () => {
      mockSyncedSessions.data = [syncedNow({ planDayId: "day-a" })];
      const renderer = await renderHome();
      await press(renderer, "INICIAR TREINO");

      expect(router.push).toHaveBeenCalledWith({
        pathname: "/(workout)/preview",
        params: { dayId: "day-b" },
      });
    });

    it("offers no workout or count while the history loads", async () => {
      mockSyncedSessions.isLoading = true;
      const renderer = await renderHome();

      expect(screenText(renderer)).not.toContain("INICIAR TREINO");
      expect(screenText(renderer)).not.toContain("Próximos Treinos");
      expect(screenText(renderer)).not.toContain("sessões");
    });

    it("warns that the sequence is unconfirmed when the history cannot load", async () => {
      mockSyncedSessions.isError = true;
      const renderer = await renderHome();

      expect(screenText(renderer)).toContain("Não foi possível conferir seu último treino.");
      expect(screenText(renderer)).toContain("INICIAR TREINO");
      expect(screenText(renderer)).not.toContain("sessões");
    });

    it("counts a late evening workout on its local day", async () => {
      jest.useFakeTimers({
        now: new Date("2026-12-14T01:00:00.000Z"),
        doNotFake: ["setTimeout", "setImmediate", "nextTick", "queueMicrotask"],
      });
      const startedAt = "2026-12-14T00:30:00.000Z";
      mockSyncedSessions.data = [syncedNow({ startedAt, endedAt: startedAt })];
      const renderer = await renderHome();
      jest.useRealTimers();

      expect(screenText(renderer)).toContain("1 de 2 sessões");
    });

    it("ignores a session still open on the API", async () => {
      mockSyncedSessions.data = [syncedNow({ endedAt: null })];
      const renderer = await renderHome();
      await press(renderer, "INICIAR TREINO");

      expect(screenText(renderer)).toContain("0 de 2 sessões");
      expect(router.push).toHaveBeenCalledWith({
        pathname: "/(workout)/preview",
        params: { dayId: "day-a" },
      });
    });
  });

  it("continues from the device's session when it is newer than the API's", async () => {
    const { sets: _sets, ...olderSession } = SESSION;
    mockSyncedSessions.data = [{ ...olderSession, planDayId: "day-b" }];
    await AsyncStorage.setItem(
      STORAGE_KEYS.lastFinishedSession,
      JSON.stringify({ ...SESSION, startedAt: "2026-12-02T10:00:00.000Z" }),
    );
    mockAssignments.data = [PLAN];
    const renderer = await renderHome();
    await act(async () => {});
    await press(renderer, "INICIAR TREINO");

    expect(router.push).toHaveBeenCalledWith({
      pathname: "/(workout)/preview",
      params: { dayId: "day-b" },
    });
  });

  it("opens a day of the week strip", async () => {
    mockAssignments.data = [];
    const renderer = await renderHome();
    const byLabelPrefix = (prefix: string) =>
      renderer.root.findAll(
        (node) =>
          typeof node.type !== "string" &&
          typeof node.props.onPress === "function" &&
          String(node.props.accessibilityLabel ?? "").startsWith(prefix),
      )[0];

    await act(async () => byLabelPrefix("Ver treino de ")?.props.onPress?.());
    expect(screenText(renderer)).toMatch(/feira|sábado|domingo/);
  });
});
