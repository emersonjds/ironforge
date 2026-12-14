import {
  type SetSuggestionWithNote,
  useSuggestNextSet,
} from "@entities/load-history/hooks/use-suggest-next-set";
import type { LoadHistoryEntry } from "@entities/load-history/schema";
import { useLoadHistoryStore } from "@entities/load-history/store";
import type { PlanExercise } from "@entities/plan";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { act, create, type ReactTestRenderer } from "react-test-renderer";

jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);

const DAY_MS = 24 * 60 * 60 * 1000;
const NOW = new Date("2026-12-09T12:00:00.000Z");

const PLAN_EXERCISE: PlanExercise = {
  id: "plan-exercise-1",
  exerciseId: "bench",
  order: 0,
  targetSets: 3,
  repRangeMin: 8,
  repRangeMax: 12,
  restSeconds: 90,
  targetRir: 2,
  isSupersetWith: null,
  coachNote: null,
};

const entry = (overrides: Partial<LoadHistoryEntry> = {}): LoadHistoryEntry => ({
  id: "entry-1",
  athleteId: "athlete-1",
  exerciseId: "bench",
  weight: 100,
  reps: 10,
  rir: 2,
  setType: "working",
  performedAt: new Date(NOW.getTime() - 2 * DAY_MS).toISOString(),
  sessionId: "session-1",
  invalidatedAt: null,
  invalidationReason: null,
  ...overrides,
});

const daysAgo = (days: number): string => new Date(NOW.getTime() - days * DAY_MS).toISOString();

const suggestionFor = async (
  entries?: LoadHistoryEntry[],
  volumeMultiplier?: number,
  extra: { sessionId?: string; fallbackLoading?: boolean } = {},
): Promise<SetSuggestionWithNote | null> => {
  if (entries) useLoadHistoryStore.setState({ entries: { "athlete-1:bench": entries } });
  let result: SetSuggestionWithNote | null = null;
  const Probe = () => {
    result = useSuggestNextSet({
      athleteId: "athlete-1",
      exerciseId: "bench",
      planExercise: PLAN_EXERCISE,
      movementPattern: "push_h",
      equipment: "barbell",
      volumeMultiplier,
      ...extra,
    });
    return null;
  };
  let renderer: ReactTestRenderer | undefined;
  await act(async () => {
    renderer = create(<Probe />);
  });
  await act(async () => renderer?.unmount());
  return result;
};

describe("useSuggestNextSet", () => {
  beforeEach(async () => {
    jest.useFakeTimers({ doNotFake: ["setImmediate", "nextTick"] });
    jest.setSystemTime(NOW);
    useLoadHistoryStore.setState({ entries: {} });
    await AsyncStorage.clear();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("hydrates the exercise and suggests a first-time set when there is no history", async () => {
    expect(await suggestionFor()).toEqual({
      weight: 0,
      reps: 8,
      reason: "first_time",
      note: "Primeira vez: ache sua carga",
    });
  });

  it("ignores warmup sets when looking for history", async () => {
    expect((await suggestionFor([entry({ setType: "warmup" })]))?.reason).toBe("first_time");
  });

  it("keeps the progression at exactly 14 days away", async () => {
    expect((await suggestionFor([entry({ performedAt: daysAgo(14) })]))?.reason).toBe(
      "increase_reps",
    );
  });

  it.each([
    [15, 90, "Retorno (leve redução)"],
    [25, 90, "Retorno (leve redução)"],
    [30, 85, "Retorno (redução moderada)"],
    [50, 80, "Retorno após pausa longa"],
  ])("after %i days away reduces the load to %ikg", async (days, weight, note) => {
    expect(await suggestionFor([entry({ performedAt: daysAgo(days) })])).toEqual({
      weight,
      reps: 8,
      reason: "stale_return",
      note,
    });
  });

  it("holds the load when the top of the range came harder than the target RIR", async () => {
    expect(await suggestionFor([entry({ reps: 12, rir: 1 })])).toEqual({
      weight: 100,
      reps: 12,
      reason: "hold_hard",
      note: "Mantenha: ainda está pesado",
    });
  });

  it("raises the weight when every recent set hit the top of the range at target RIR", async () => {
    expect((await suggestionFor([entry({ reps: 12, rir: 2 })]))?.note).toBe(
      "+2,5 kg: você fechou a faixa",
    );
  });

  it("asks for one more rep while the last set is below the range top with reps in reserve", async () => {
    const older = entry({ id: "older", reps: 6, sessionId: "session-0", performedAt: daysAgo(5) });

    expect(await suggestionFor([older, entry({ reps: 10, rir: 2 })])).toEqual({
      weight: 100,
      reps: 11,
      reason: "increase_reps",
      note: "Mesma carga, tente +1 rep",
    });
  });

  it("holds the load when the last set left nothing in reserve", async () => {
    expect((await suggestionFor([entry({ reps: 10, rir: 0 })]))?.note).toBe(
      "Mantenha: ainda está pesado",
    );
  });

  it("ignores a missing RIR and raises the load at the top of the range", async () => {
    expect((await suggestionFor([entry({ reps: 12, rir: null })]))?.weight).toBe(102.5);
  });

  it("holds the load in a deload week", async () => {
    expect((await suggestionFor([entry({ reps: 12 })], 0.6))?.note).toBe(
      "Semana leve: mantenha a carga",
    );
  });

  it("never feeds the sets of the session in progress into the rule", async () => {
    const today = entry({
      id: "today",
      reps: 6,
      rir: 0,
      sessionId: "session-now",
      performedAt: daysAgo(0),
    });

    expect(
      (await suggestionFor([entry({ reps: 12 }), today], undefined, { sessionId: "session-now" }))
        ?.reason,
    ).toBe("increase_weight");
  });

  it("waits while the API history loads and the phone has none", async () => {
    expect(await suggestionFor([], undefined, { fallbackLoading: true })).toBeNull();
  });

  it("uses the phone history even while the API loads", async () => {
    expect((await suggestionFor([entry()], undefined, { fallbackLoading: true }))?.reason).toBe(
      "increase_reps",
    );
  });
});
