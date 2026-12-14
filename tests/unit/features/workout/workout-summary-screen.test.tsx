import { type LoadHistoryEntry, useLoadHistoryStore } from "@entities/load-history";
import { fetchLoadHistory, type RemoteLoadHistoryEntry } from "@entities/load-history/api";
import type { AssignedPlan } from "@entities/plan";
import type { SetLog } from "@entities/session";
import type { StoredSession } from "@features/workout/hooks/use-last-finished-session";
import { WorkoutSummaryScreen } from "@features/workout/screens/workout-summary-screen";
import { STORAGE_KEYS } from "@lib/storage/keys";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { router } from "expo-router";
import { TextInput } from "react-native";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { ASSIGNED_PLAN, findApiExercise, UNKNOWN_ID } from "../../../support/assigned-plan";
import { press, screenText, typeText } from "../../../support/screen";

jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);
jest.mock("react-native-reanimated", () => require("react-native-reanimated/mock"));
jest.mock(
  "react-native-safe-area-context",
  () => require("react-native-safe-area-context/jest/mock").default,
);
jest.mock("expo-router", () => ({ router: { replace: jest.fn() } }));
jest.mock("@entities/load-history/api", () => ({
  ...jest.requireActual("@entities/load-history/api"),
  fetchLoadHistory: jest.fn(),
}));
jest.mock("@entities/plan", () => ({
  ...jest.requireActual("@entities/plan"),
  useAssignments: () => mockAssignments,
}));
jest.mock("@entities/exercise", () => ({
  ...jest.requireActual("@entities/exercise"),
  useExercise: (exerciseId: string | null) => mockFindExercise(exerciseId),
}));

const mockAssignments: { data: AssignedPlan[] | undefined } = { data: [ASSIGNED_PLAN] };
const mockFindExercise = findApiExercise;

const set = (overrides: Partial<SetLog>): SetLog => ({
  id: "set-1",
  sessionId: "session-1",
  exerciseId: "a1b2c3d4-0000-4000-8000-00000000be01",
  planExerciseId: "a1b2c3d4-0000-4000-8000-0000000000e1",
  assignedPlanId: null,
  setIndex: 1,
  type: "working",
  weight: 100,
  reps: 8,
  rir: 2,
  restTakenSeconds: null,
  completedAt: "2026-12-01T10:10:00.000Z",
  notes: null,
  editedAt: null,
  originalWeight: null,
  deletedAt: null,
  syncedAt: null,
  ...overrides,
});

const SESSION: StoredSession = {
  id: "session-1",
  athleteId: "student-a",
  assignedPlanId: null,
  planDayId: "a1b2c3d4-0000-4000-8000-0000000000d1",
  startedAt: "2026-12-01T10:00:00.000Z",
  endedAt: "2026-12-01T10:45:00.000Z",
  bodyweightKg: null,
  perceivedFatigue: null,
  notes: "Ombro bem",
  syncedAt: null,
  sets: [
    set({}),
    set({
      id: "set-2",
      exerciseId: "a1b2c3d4-0000-4000-8000-00000000c102",
      planExerciseId: "a1b2c3d4-0000-4000-8000-0000000000e2",
      weight: 0,
      reps: 12,
    }),
  ],
};

const storeSession = (session: StoredSession) =>
  AsyncStorage.setItem(STORAGE_KEYS.lastFinishedSession, JSON.stringify(session));

let mounted: ReactTestRenderer | undefined;
const readStorage = jest.mocked(AsyncStorage.getItem).getMockImplementation();

const renderSummary = async (): Promise<ReactTestRenderer> => {
  let renderer: ReactTestRenderer | undefined;
  await act(async () => {
    renderer = create(
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <WorkoutSummaryScreen />
      </QueryClientProvider>,
    );
  });
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 20));
  });
  if (!renderer) throw new Error("summary did not render");
  mounted = renderer;
  return renderer;
};

describe("WorkoutSummaryScreen", () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    jest.clearAllMocks();
    jest.mocked(fetchLoadHistory).mockRejectedValue(new Error("offline"));
    mockAssignments.data = [ASSIGNED_PLAN];
  });
  afterEach(() => {
    act(() => mounted?.unmount());
    mounted = undefined;
    if (readStorage) jest.mocked(AsyncStorage.getItem).mockImplementation(readStorage);
  });

  it("has nothing to summarize without a finished session", async () => {
    const renderer = await renderSummary();

    expect(screenText(renderer)).toContain("Nada pra resumir ainda");
    await press(renderer, "Voltar");
    expect(router.replace).toHaveBeenCalledWith("/(app)");
  });

  it("summarizes the day, marks skipped exercises and saves the comment", async () => {
    await storeSession(SESSION);
    const renderer = await renderSummary();
    const text = screenText(renderer);

    expect(text).toContain("Peito e tríceps");
    expect(text).toContain("Supino reto com barra");
    expect(text).toContain("Supino inclinado com halteres");
    expect(text).toContain("2 séries");
    expect(text).toContain("0.8t");
    expect(text).toContain("100kg× 8");
    expect(text).toContain("× 12");
    expect(text).toContain("não executado");

    const input = renderer.root.findByType(TextInput);
    expect(input.props.value).toBe("Ombro bem");
    await typeText(renderer, "Cansado hoje");
    await press(renderer, "CONCLUIR SESSÃO");
    const stored = JSON.parse(
      (await AsyncStorage.getItem(STORAGE_KEYS.lastFinishedSession)) ?? "null",
    );
    expect(stored.notes).toBe("Cansado hoje");
    expect(router.replace).toHaveBeenCalledWith("/(app)");
  });

  it("falls back to a generic title for a day outside the plan", async () => {
    await storeSession({ ...SESSION, planDayId: null, notes: null, sets: [set({})] });
    const renderer = await renderSummary();
    const text = screenText(renderer);

    expect(text).toContain("Treino");
    expect(text).toContain("1 série");
    expect(text).toContain("Supino reto com barra");
    expect(text).not.toContain("não executado");
  });

  it("builds the rows from the logged sets when the plan is not in cache", async () => {
    mockAssignments.data = [];
    await storeSession(SESSION);
    const text = screenText(await renderSummary());

    expect(text).toContain("Treino");
    expect(text).toContain("Supino reto com barra");
    expect(text).toContain("Supino inclinado com halteres");
    expect(text).toContain("100kg× 8");
    expect(text).toContain("× 12");
    expect(text).not.toContain("não executado");
  });

  it("labels an exercise missing from the catalog", async () => {
    await storeSession({ ...SESSION, planDayId: null, sets: [set({ exerciseId: UNKNOWN_ID })] });

    expect(screenText(await renderSummary())).toContain("Exercício");
  });

  describe("comparison with the previous session", () => {
    const BENCH_KEY = `${STORAGE_KEYS.loadHistoryPrefix}:student-a:a1b2c3d4-0000-4000-8000-00000000be01`;

    const history = (overrides: Partial<LoadHistoryEntry>): LoadHistoryEntry => ({
      id: "lh-1",
      athleteId: "student-a",
      exerciseId: "a1b2c3d4-0000-4000-8000-00000000be01",
      weight: 100,
      reps: 8,
      rir: 2,
      setType: "working",
      performedAt: "2026-11-24T10:10:00.000Z",
      sessionId: "session-0",
      invalidatedAt: null,
      invalidationReason: null,
      ...overrides,
    });

    const storeBenchHistory = (entries: LoadHistoryEntry[]) =>
      AsyncStorage.setItem(BENCH_KEY, JSON.stringify(entries));

    const benchSummary = async () => {
      await storeSession(SESSION);
      return screenText(await renderSummary());
    };

    beforeEach(() => {
      useLoadHistoryStore.setState({ entries: {} });
      jest.restoreAllMocks();
      jest.mocked(fetchLoadHistory).mockRejectedValue(new Error("offline"));
    });

    it("shows the weight increase over the previous session", async () => {
      await storeBenchHistory([history({ weight: 95 })]);

      expect(await benchSummary()).toContain("+5kg ▲");
    });

    it("shows a regression against the previous session", async () => {
      await storeBenchHistory([history({ weight: 110 })]);

      expect(await benchSummary()).toContain("-10kg");
    });

    it("shows the same weight when nothing changed", async () => {
      await storeBenchHistory([history({})]);

      expect(await benchSummary()).toContain("mesmo peso");
    });

    it("shows no badge for a first-time exercise", async () => {
      const text = await benchSummary();

      expect(text).toContain("100kg× 8");
      expect(text).not.toContain("mesmo peso");
      expect(text).not.toContain("▲");
    });

    it("never compares the just-finished session with itself", async () => {
      await storeBenchHistory([
        history({ id: "lh-old", weight: 95 }),
        history({
          id: "lh-now",
          sessionId: "session-1",
          weight: 100,
          performedAt: "2026-12-01T10:10:00.000Z",
        }),
      ]);
      expect(await benchSummary()).toContain("+5kg ▲");
    });

    it("shows no badge when only the just-finished session is in history", async () => {
      await storeBenchHistory([history({ sessionId: "session-1" })]);
      const text = await benchSummary();

      expect(text).toContain("100kg× 8");
      expect(text).not.toContain("mesmo peso");
    });

    it("shows no badge when the history cannot be read offline", async () => {
      jest
        .spyOn(AsyncStorage, "getItem")
        .mockImplementation((key: string) =>
          key.startsWith(STORAGE_KEYS.loadHistoryPrefix)
            ? Promise.reject(new Error("offline"))
            : Promise.resolve(JSON.stringify(SESSION)),
        );
      const text = await benchSummary();

      expect(text).toContain("100kg× 8");
      expect(text).not.toContain("mesmo peso");
    });
  });
  describe("comparison with the API history on a fresh install", () => {
    const CURRENT_SESSION_ID = "6f1c2b9e-1d2a-4c3b-8e4f-5a6b7c8d9e01";
    const OLD_SESSION_ID = "6f1c2b9e-1d2a-4c3b-8e4f-5a6b7c8d9e02";

    const remoteRow = (overrides: Partial<RemoteLoadHistoryEntry>): RemoteLoadHistoryEntry => ({
      id: "6f1c2b9e-1d2a-4c3b-8e4f-5a6b7c8d9e10",
      athleteId: "6f1c2b9e-1d2a-4c3b-8e4f-5a6b7c8d9e11",
      exerciseId: "6f1c2b9e-1d2a-4c3b-8e4f-5a6b7c8d9e12",
      sessionId: OLD_SESSION_ID,
      setLogId: "6f1c2b9e-1d2a-4c3b-8e4f-5a6b7c8d9e13",
      weight: 95,
      reps: 8,
      rir: 2,
      setType: "working",
      performedAt: "2026-11-24T10:10:00.000Z",
      ...overrides,
    });

    const benchRemote = (rows: RemoteLoadHistoryEntry[]) =>
      jest
        .mocked(fetchLoadHistory)
        .mockImplementation(async (exerciseId) =>
          exerciseId === "a1b2c3d4-0000-4000-8000-00000000be01" ? rows : [],
        );

    const freshSummary = async () => {
      await storeSession({ ...SESSION, id: CURRENT_SESSION_ID });
      return screenText(await renderSummary());
    };

    beforeEach(() => {
      useLoadHistoryStore.setState({ entries: {} });
    });

    it("shows the badge from the API history when the phone has none", async () => {
      benchRemote([remoteRow({})]);

      expect(await freshSummary()).toContain("+5kg ▲");
    });

    it("compares only with the latest API session, never the one just finished", async () => {
      benchRemote([
        remoteRow({
          performedAt: "2026-11-17T10:10:00.000Z",
          sessionId: "6f1c2b9e-1d2a-4c3b-8e4f-5a6b7c8d9e03",
          weight: 50,
        }),
        remoteRow({ weight: 110 }),
        remoteRow({
          sessionId: CURRENT_SESSION_ID,
          weight: 100,
          performedAt: "2026-12-01T10:10:00.000Z",
        }),
        remoteRow({ setType: "warmup", weight: 40, performedAt: "2026-11-24T10:00:00.000Z" }),
      ]);

      expect(await freshSummary()).toContain("-10kg");
    });

    it("never asks the API when the phone has the history", async () => {
      await AsyncStorage.setItem(
        `${STORAGE_KEYS.loadHistoryPrefix}:student-a:a1b2c3d4-0000-4000-8000-00000000be01`,
        JSON.stringify([
          {
            id: "lh-1",
            athleteId: "student-a",
            exerciseId: "a1b2c3d4-0000-4000-8000-00000000be01",
            weight: 95,
            reps: 8,
            rir: 2,
            setType: "working",
            performedAt: "2026-11-24T10:10:00.000Z",
            sessionId: "session-0",
            invalidatedAt: null,
            invalidationReason: null,
          },
        ]),
      );
      benchRemote([remoteRow({ weight: 110 })]);

      expect(await freshSummary()).toContain("+5kg ▲");
      expect(fetchLoadHistory).not.toHaveBeenCalledWith("a1b2c3d4-0000-4000-8000-00000000be01");
    });

    it("shows no badge when the API cannot be reached", async () => {
      const text = await freshSummary();

      expect(text).toContain("100kg× 8");
      expect(text).not.toContain("▲");
      expect(text).not.toContain("mesmo peso");
    });
  });
});
