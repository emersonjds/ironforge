import type { PlanDay, PlanExercise } from "@entities/plan";
import {
  deleteSetRequest,
  finishSessionRequest,
  logSetRequest,
  type SessionWithSets,
  type SetLog,
  startSessionRequest,
  updateSetRequest,
} from "@entities/session";
import { useActiveSessionStore } from "@features/workout/store";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { STORAGE_KEYS } from "@shared/lib/storage/keys";

jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);

jest.mock("@entities/session", () => ({
  ...jest.requireActual("@entities/session"),
  startSessionRequest: jest.fn(),
  finishSessionRequest: jest.fn(),
  logSetRequest: jest.fn(),
  updateSetRequest: jest.fn(),
  deleteSetRequest: jest.fn(),
  fetchResumableSession: jest.fn(),
}));

const startSessionMock = startSessionRequest as jest.MockedFunction<typeof startSessionRequest>;
const finishSessionMock = finishSessionRequest as jest.MockedFunction<typeof finishSessionRequest>;
const logSetMock = logSetRequest as jest.MockedFunction<typeof logSetRequest>;
const updateSetMock = updateSetRequest as jest.MockedFunction<typeof updateSetRequest>;
const deleteSetMock = deleteSetRequest as jest.MockedFunction<typeof deleteSetRequest>;

const planExercise = (id: string, order: number): PlanExercise => ({
  id,
  exerciseId: `ex-${order}`,
  order,
  targetSets: 3,
  repRangeMin: 8,
  repRangeMax: 12,
  restSeconds: 90,
  targetRir: 2,
  isSupersetWith: null,
  coachNote: null,
});

const PLAN_DAY: PlanDay = {
  id: "day-1",
  slotLabel: "A",
  slotIndex: 0,
  name: "Peito e tríceps",
  targetDaysOfWeek: [],
  exercises: [planExercise("pe-1", 0), planExercise("pe-2", 1), planExercise("pe-3", 2)],
};

const setLog = (id: string, planExerciseId: string, overrides: Partial<SetLog> = {}): SetLog => ({
  id,
  sessionId: "session-1",
  exerciseId: "ex-0",
  planExerciseId,
  assignedPlanId: null,
  setIndex: 1,
  type: "working",
  weight: 100,
  reps: 8,
  rir: 2,
  restTakenSeconds: 90,
  completedAt: "2026-12-01T10:05:00.000Z",
  notes: null,
  editedAt: null,
  originalWeight: null,
  deletedAt: null,
  syncedAt: null,
  ...overrides,
});

const SESSION: SessionWithSets = {
  id: "session-1",
  athleteId: "athlete-1",
  assignedPlanId: null,
  planDayId: "day-1",
  startedAt: "2026-12-01T10:00:00.000Z",
  endedAt: null,
  bodyweightKg: null,
  perceivedFatigue: null,
  notes: null,
  syncedAt: "2026-12-01T10:00:01.000Z",
  sets: [
    setLog("set-1", "pe-1"),
    setLog("set-2", "pe-2"),
    setLog("set-3", "pe-1", { setIndex: 2 }),
  ],
};

const flush = () => new Promise((resolve) => setImmediate(resolve));

const store = () => useActiveSessionStore.getState();

describe("useActiveSessionStore local actions", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    deleteSetMock.mockResolvedValue(undefined);
    useActiveSessionStore.setState({
      session: null,
      planDay: null,
      pendingFinishes: [],
      currentExerciseIndex: 0,
      pendingAction: null,
    });
  });

  it("sets and clears the pending action", () => {
    const action = { type: "openKeypad", planExerciseId: "pe-1", setIndex: 2 } as const;
    store().setPendingAction(action);
    expect(store().pendingAction).toEqual(action);

    store().clearPendingAction();
    expect(store().pendingAction).toBeNull();
  });

  it("refuses to log a set without an active session", () => {
    expect(() =>
      store().logSet({
        planExerciseId: "pe-1",
        exerciseId: "ex-0",
        setIndex: 1,
        weight: 100,
        reps: 8,
        rir: 2,
        restTakenSeconds: 90,
      }),
    ).toThrow("no active session");
  });

  it("ignores set changes and ending when there is no active session", () => {
    store().editSet("set-1", { weight: 110 });
    store().deleteSet("set-1");
    store().removeLastSet("pe-1");

    expect(store().endSession()).toBeNull();
    expect(store().setsForExercise("pe-1")).toEqual([]);
    expect(deleteSetMock).not.toHaveBeenCalled();
    expect(updateSetMock).not.toHaveBeenCalled();
  });

  it("ignores an edit for a set that is not in the session", () => {
    useActiveSessionStore.setState({ session: SESSION });

    store().editSet("missing", { weight: 110 });

    expect(store().session).toEqual(SESSION);
    expect(updateSetMock).not.toHaveBeenCalled();
  });

  it("lists the sets of one exercise and removes only its last one", () => {
    useActiveSessionStore.setState({ session: SESSION });

    expect(
      store()
        .setsForExercise("pe-1")
        .map((set) => set.id),
    ).toEqual(["set-1", "set-3"]);

    store().removeLastSet("pe-1");

    expect(
      store()
        .setsForExercise("pe-1")
        .map((set) => set.id),
    ).toEqual(["set-1"]);
    expect(deleteSetMock).toHaveBeenCalledWith("set-3");
  });

  it("removes nothing for an exercise without sets", () => {
    useActiveSessionStore.setState({ session: SESSION });

    store().removeLastSet("pe-3");

    expect(store().session?.sets).toHaveLength(3);
    expect(deleteSetMock).not.toHaveBeenCalled();
  });

  it("moves between exercises without leaving the plan day", () => {
    useActiveSessionStore.setState({ planDay: PLAN_DAY });

    store().prevExercise();
    expect(store().currentExerciseIndex).toBe(0);

    store().setExerciseIndex(1);
    store().nextExercise();
    expect(store().currentExerciseIndex).toBe(2);

    store().nextExercise();
    expect(store().currentExerciseIndex).toBe(2);

    store().prevExercise();
    expect(store().currentExerciseIndex).toBe(1);
  });

  it("does not advance without a plan day", () => {
    store().nextExercise();

    expect(store().currentExerciseIndex).toBe(0);
  });

  it("cancels the session without queueing a finish", () => {
    useActiveSessionStore.setState({
      session: SESSION,
      planDay: PLAN_DAY,
      currentExerciseIndex: 2,
    });

    store().cancelSession();

    expect(store().session).toBeNull();
    expect(store().planDay).toBeNull();
    expect(store().currentExerciseIndex).toBe(0);
    expect(store().pendingFinishes).toEqual([]);
  });

  it("keeps the local session when the server start fails", async () => {
    startSessionMock.mockRejectedValue(new Error("offline"));

    store().startSession(PLAN_DAY, "athlete-1");
    await flush();

    expect(store().session?.syncedAt).toBeNull();
    expect(store().session?.planDayId).toBe("day-1");
  });

  it("keeps a finished workout queued while its server session cannot be created", async () => {
    startSessionMock.mockRejectedValue(new Error("offline"));
    useActiveSessionStore.setState({
      pendingFinishes: [
        { ...SESSION, endedAt: "2026-12-01T11:00:00.000Z", syncedAt: null, serverSessionId: null },
      ],
    });

    expect(await store().syncPendingWork()).toBe(false);

    expect(store().pendingFinishes).toHaveLength(1);
    expect(logSetMock).not.toHaveBeenCalled();
    expect(finishSessionMock).not.toHaveBeenCalled();
  });
});

describe("useActiveSessionStore rehydration", () => {
  afterEach(async () => {
    await AsyncStorage.clear();
  });

  const rehydrateWith = async (state: Record<string, unknown>) => {
    await AsyncStorage.setItem(STORAGE_KEYS.activeSession, JSON.stringify({ state, version: 0 }));
    await useActiveSessionStore.persist.rehydrate();
  };

  it("restores a valid session and exercise index, keeping soft-deleted sets as tombstones", async () => {
    const deleted = setLog("set-4", "pe-2", { deletedAt: "2026-12-01T10:20:00.000Z" });

    await rehydrateWith({
      session: { ...SESSION, sets: [...SESSION.sets, deleted] },
      planDay: PLAN_DAY,
      currentExerciseIndex: 2,
      pendingAction: { type: "openKeypad", planExerciseId: "pe-1", setIndex: 2 },
    });

    expect(store().session?.sets.map((set) => set.id)).toEqual([
      "set-1",
      "set-2",
      "set-3",
      "set-4",
    ]);
    expect(
      store()
        .setsForExercise("pe-2")
        .map((set) => set.id),
    ).not.toContain("set-4");
    expect(store().planDay?.id).toBe("day-1");
    expect(store().currentExerciseIndex).toBe(2);
    expect(store().pendingAction).toBeNull();
  });

  it("starts at the first exercise when the stored index is missing", async () => {
    await rehydrateWith({ session: SESSION, planDay: PLAN_DAY });

    expect(store().currentExerciseIndex).toBe(0);
  });
});
