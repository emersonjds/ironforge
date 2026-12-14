import { useLoadHistoryStore } from "@entities/load-history";
import type { PlanDay, PlanExercise } from "@entities/plan";
import { reconcileActiveSession, useActiveSessionStore } from "@features/workout/store";
import AsyncStorage from "@react-native-async-storage/async-storage";

jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);

jest.mock("@entities/session", () => ({
  ...jest.requireActual("@entities/session"),
  startSessionRequest: jest.fn(() => new Promise(() => undefined)),
  finishSessionRequest: jest.fn(() => new Promise(() => undefined)),
  logSetRequest: jest.fn(() => new Promise(() => undefined)),
  updateSetRequest: jest.fn(() => new Promise(() => undefined)),
  deleteSetRequest: jest.fn(() => Promise.resolve()),
  fetchResumableSession: jest.fn(() => Promise.resolve(null)),
}));

const planExercise = (id: string, exerciseId: string): PlanExercise => ({
  id,
  exerciseId,
  order: 0,
  targetSets: 3,
  repRangeMin: 6,
  repRangeMax: 10,
  restSeconds: 90,
  targetRir: 2,
  isSupersetWith: null,
  coachNote: null,
});

const planDay = (id: string, exercise: PlanExercise): PlanDay => ({
  id,
  slotLabel: "A",
  slotIndex: 0,
  name: "Treino",
  targetDaysOfWeek: [],
  exercises: [exercise],
});

const OLD_PLAN_DAY = planDay("day-old", planExercise("pe-old", "bench"));
const NEW_PLAN_DAY = planDay("day-new", planExercise("pe-new", "bench"));

const logBench = (weight: number) =>
  useActiveSessionStore.getState().logSet({
    planExerciseId: "pe-old",
    exerciseId: "bench",
    setIndex: 1,
    weight,
    reps: 8,
    rir: 2,
    restTakenSeconds: null,
  });

const benchHistory = () => useLoadHistoryStore.getState().getEntriesFor("athlete-1", "bench");

describe("load history across a plan change", () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    useLoadHistoryStore.setState({ entries: {} });
    useActiveSessionStore.setState({
      session: null,
      planDay: null,
      currentExerciseIndex: 0,
      pendingAction: null,
    });
    useActiveSessionStore.getState().startSession(OLD_PLAN_DAY, "athlete-1", "assignment-old");
  });

  it("keeps the history of an exercise when the student starts a new plan", async () => {
    logBench(80);
    useActiveSessionStore.getState().endSession();
    await reconcileActiveSession([]);
    useActiveSessionStore.getState().startSession(NEW_PLAN_DAY, "athlete-1", "assignment-new");

    expect(benchHistory().map((entry) => entry.weight)).toEqual([80]);
  });

  it("removes the history entry when the student deletes the set", () => {
    const set = logBench(80);
    useActiveSessionStore.getState().deleteSet(set.id);

    expect(benchHistory()).toEqual([]);
  });

  it("rewrites the history entry when the student edits the set", () => {
    const set = logBench(80);
    useActiveSessionStore.getState().editSet(set.id, { weight: 85 });

    expect(benchHistory().map((entry) => entry.weight)).toEqual([85]);
  });
});
