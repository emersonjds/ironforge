import type { LoadHistoryEntry } from "@entities/load-history/schema";
import { useLoadHistoryStore } from "@entities/load-history/store";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { STORAGE_KEYS } from "@shared/lib/storage/keys";
import { purgeUserData } from "@shared/lib/storage/user-data";

jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);

const KEY = `${STORAGE_KEYS.loadHistoryPrefix}:athlete-1:bench`;

const entry = (overrides: Partial<LoadHistoryEntry> = {}): LoadHistoryEntry => ({
  id: "entry-1",
  athleteId: "athlete-1",
  exerciseId: "bench",
  weight: 100,
  reps: 8,
  rir: 2,
  setType: "working",
  performedAt: "2026-12-01T10:00:00.000Z",
  sessionId: "session-1",
  invalidatedAt: null,
  invalidationReason: null,
  ...overrides,
});

const flush = () => new Promise((resolve) => setImmediate(resolve));

const storedEntries = async (): Promise<LoadHistoryEntry[]> =>
  JSON.parse((await AsyncStorage.getItem(KEY)) ?? "[]");

describe("useLoadHistoryStore", () => {
  beforeEach(async () => {
    useLoadHistoryStore.setState({ entries: {} });
    await AsyncStorage.clear();
    jest.restoreAllMocks();
  });

  it("hydrates an exercise with nothing stored as an empty list", async () => {
    await useLoadHistoryStore.getState().hydrateForExercise("athlete-1", "bench");

    expect(useLoadHistoryStore.getState().entries["athlete-1:bench"]).toEqual([]);
  });

  it("hydrates only the stored entries that pass the schema", async () => {
    await AsyncStorage.setItem(KEY, JSON.stringify([entry(), { id: "broken", weight: -1 }]));

    await useLoadHistoryStore.getState().hydrateForExercise("athlete-1", "bench");

    expect(useLoadHistoryStore.getState().entries["athlete-1:bench"]).toEqual([entry()]);
  });

  it("treats a stored value that is not a list as empty", async () => {
    await AsyncStorage.setItem(KEY, JSON.stringify({ id: "entry-1" }));

    await useLoadHistoryStore.getState().hydrateForExercise("athlete-1", "bench");

    expect(useLoadHistoryStore.getState().entries["athlete-1:bench"]).toEqual([]);
  });

  it("treats corrupt stored JSON as empty", async () => {
    await AsyncStorage.setItem(KEY, "{not json");

    await useLoadHistoryStore.getState().hydrateForExercise("athlete-1", "bench");

    expect(useLoadHistoryStore.getState().entries["athlete-1:bench"]).toEqual([]);
  });

  it("does not read storage again once an exercise is hydrated", async () => {
    await useLoadHistoryStore.getState().hydrateForExercise("athlete-1", "bench");
    await AsyncStorage.setItem(KEY, JSON.stringify([entry()]));

    await useLoadHistoryStore.getState().hydrateForExercise("athlete-1", "bench");

    expect(useLoadHistoryStore.getState().entries["athlete-1:bench"]).toEqual([]);
  });

  it("adds a new entry and persists it", async () => {
    await useLoadHistoryStore.getState().upsert(entry());
    await flush();

    expect(useLoadHistoryStore.getState().getEntriesFor("athlete-1", "bench")).toEqual([entry()]);
    expect(await storedEntries()).toEqual([entry()]);
  });

  it("replaces an entry with the same id instead of duplicating it", async () => {
    await useLoadHistoryStore.getState().upsert(entry());
    await useLoadHistoryStore.getState().upsert(entry({ weight: 102.5 }));
    await flush();

    expect(useLoadHistoryStore.getState().getEntriesFor("athlete-1", "bench")).toEqual([
      entry({ weight: 102.5 }),
    ]);
    expect(await storedEntries()).toEqual([entry({ weight: 102.5 })]);
  });

  it("keeps the entry in memory when the storage write fails", async () => {
    jest.spyOn(AsyncStorage, "setItem").mockRejectedValueOnce(new Error("disk full"));

    await useLoadHistoryStore.getState().upsert(entry());
    await flush();

    expect(useLoadHistoryStore.getState().getEntriesFor("athlete-1", "bench")).toEqual([entry()]);
  });

  it("invalidates an entry, hiding it from reads and persisting the reason", async () => {
    await useLoadHistoryStore.getState().upsert(entry());
    await useLoadHistoryStore.getState().upsert(entry({ id: "entry-2", weight: 90 }));

    await useLoadHistoryStore
      .getState()
      .invalidate("entry-1", "athlete-1", "bench", "manual_override");
    await flush();

    expect(useLoadHistoryStore.getState().getEntriesFor("athlete-1", "bench")).toEqual([
      entry({ id: "entry-2", weight: 90 }),
    ]);
    const stored = await storedEntries();
    expect(stored[0]?.invalidationReason).toBe("manual_override");
    expect(stored[0]?.invalidatedAt).toEqual(expect.any(String));
  });

  it("invalidating an exercise never loaded leaves it empty", async () => {
    await useLoadHistoryStore.getState().invalidate("entry-1", "athlete-1", "bench", "coach_reset");

    expect(useLoadHistoryStore.getState().getEntriesFor("athlete-1", "bench")).toEqual([]);
  });

  it("returns the most recent valid working set as the last entry", async () => {
    const { upsert, invalidate } = useLoadHistoryStore.getState();
    await upsert(entry({ id: "old", performedAt: "2026-11-01T10:00:00.000Z" }));
    await upsert(entry({ id: "latest", performedAt: "2026-12-01T10:00:00.000Z" }));
    await upsert(
      entry({ id: "warmup", setType: "warmup", performedAt: "2026-12-02T10:00:00.000Z" }),
    );
    await upsert(entry({ id: "voided", performedAt: "2026-12-03T10:00:00.000Z" }));
    await invalidate("voided", "athlete-1", "bench", "rom_change");

    expect(useLoadHistoryStore.getState().getLastEntry("athlete-1", "bench")?.id).toBe("latest");
  });

  it("returns no last entry for an exercise without history", () => {
    expect(useLoadHistoryStore.getState().getLastEntry("athlete-1", "squat")).toBeNull();
  });

  it("clears every cached entry on user data purge", async () => {
    await useLoadHistoryStore.getState().upsert(entry());

    await purgeUserData();

    expect(useLoadHistoryStore.getState().entries).toEqual({});
  });

  describe("getPreviousSessionEntries", () => {
    const previousIds = (excludeSessionId: string) =>
      useLoadHistoryStore
        .getState()
        .getPreviousSessionEntries("athlete-1", "bench", excludeSessionId)
        .map((previous) => previous.id);

    it("returns the working sets of the most recent other session", async () => {
      const { upsert } = useLoadHistoryStore.getState();
      await upsert(
        entry({ id: "old", sessionId: "session-0", performedAt: "2026-11-20T10:00:00.000Z" }),
      );
      await upsert(
        entry({ id: "last-a", sessionId: "session-1", performedAt: "2026-11-27T10:00:00.000Z" }),
      );
      await upsert(
        entry({ id: "last-b", sessionId: "session-1", performedAt: "2026-11-27T10:05:00.000Z" }),
      );
      await upsert(entry({ id: "warmup", sessionId: "session-1", setType: "warmup" }));
      await upsert(
        entry({ id: "now", sessionId: "session-2", performedAt: "2026-12-04T10:00:00.000Z" }),
      );

      expect(previousIds("session-2")).toEqual(["last-a", "last-b"]);
    });

    it("never returns the excluded session and skips invalidated sets", async () => {
      const { upsert } = useLoadHistoryStore.getState();
      await upsert(entry({ id: "now", sessionId: "session-2" }));
      await upsert(
        entry({ id: "voided", sessionId: "session-1", invalidatedAt: "2026-12-02T10:00:00.000Z" }),
      );

      expect(previousIds("session-2")).toEqual([]);
    });
  });
});
