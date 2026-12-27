import type { SetLog } from "@entities/session";
import {
  parseStoredSession,
  persistLastFinishedSession,
  type StoredSession,
  updateLastFinishedSessionNotes,
  useLastFinishedSession,
} from "@features/workout/hooks/use-last-finished-session";
import {
  persistSessionToHistory,
  type SessionHistoryMap,
  useSessionHistory,
} from "@features/workout/hooks/use-session-history";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { STORAGE_KEYS } from "@shared/lib/storage/keys";
import { getPurgeEpoch } from "@shared/lib/storage/user-data";
import { act, create, type ReactTestRenderer } from "react-test-renderer";

jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);

const SET: SetLog = {
  id: "set-1",
  sessionId: "session-1",
  exerciseId: "bench",
  planExerciseId: null,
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
};

const SESSION: StoredSession = {
  id: "session-1",
  athleteId: "student-a",
  assignedPlanId: null,
  planDayId: "day-1",
  startedAt: "2026-12-01T10:00:00.000Z",
  endedAt: "2026-12-01T11:00:00.000Z",
  bodyweightKg: 82.5,
  notes: null,
  perceivedFatigue: null,
  syncedAt: null,
  sets: [SET],
};

const STORED_SESSION: StoredSession = { ...SESSION, bodyweightKg: null };

const storedLast = async () =>
  JSON.parse((await AsyncStorage.getItem(STORAGE_KEYS.lastFinishedSession)) ?? "null");
const storedHistory = async () =>
  JSON.parse((await AsyncStorage.getItem(STORAGE_KEYS.sessionHistory)) ?? "null");

const renderHookValue = async <T,>(useHook: () => T): Promise<T | undefined> => {
  let value: T | undefined;
  const Probe = () => {
    value = useHook();
    return null;
  };
  let renderer: ReactTestRenderer | undefined;
  await act(async () => {
    renderer = create(<Probe />);
  });
  await act(async () => renderer?.unmount());
  return value;
};

describe("finished session storage", () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    jest.restoreAllMocks();
  });

  it("parses a stored session and drops soft-deleted sets", () => {
    const deleted: SetLog = { ...SET, id: "set-2", deletedAt: "2026-12-01T10:20:00.000Z" };

    expect(parseStoredSession(JSON.stringify({ ...SESSION, sets: [SET, deleted] }))?.sets).toEqual([
      SET,
    ]);
  });

  it("rejects corrupt JSON and sessions outside the schema", () => {
    expect(parseStoredSession("{not json")).toBeNull();
    expect(parseStoredSession(JSON.stringify({ id: "session-1" }))).toBeNull();
  });

  it("persists the finished session and its history entry without bodyweight", async () => {
    await persistLastFinishedSession(SESSION);

    expect(await storedLast()).toEqual(STORED_SESSION);
    expect(await storedHistory()).toEqual({ "2026-12-01": STORED_SESSION });
  });

  it("files a late evening session under its local day", async () => {
    await persistSessionToHistory({ ...SESSION, startedAt: "2026-12-02T00:30:00.000Z" });

    expect(Object.keys(await storedHistory())).toEqual(["2026-12-01"]);
  });

  it("keeps valid history days and drops corrupt ones when adding a session", async () => {
    const older: StoredSession = {
      ...STORED_SESSION,
      id: "session-0",
      startedAt: "2026-11-30T10:00:00.000Z",
    };
    await AsyncStorage.setItem(
      STORAGE_KEYS.sessionHistory,
      JSON.stringify({ "2026-11-30": older, "2026-11-29": { id: "broken" } }),
    );

    await persistSessionToHistory(SESSION);

    expect(await storedHistory()).toEqual({ "2026-11-30": older, "2026-12-01": STORED_SESSION });
  });

  it.each(["{not json", "null"])(
    "replaces an unreadable history (%s) with the new session",
    async (raw) => {
      await AsyncStorage.setItem(STORAGE_KEYS.sessionHistory, raw);

      await persistSessionToHistory(SESSION);

      expect(await storedHistory()).toEqual({ "2026-12-01": STORED_SESSION });
    },
  );

  it("does not write history captured before a purge", async () => {
    await persistSessionToHistory(SESSION, getPurgeEpoch() - 1);

    expect(await storedHistory()).toBeNull();
  });

  it("updates the notes of the last finished session and its history day", async () => {
    await persistLastFinishedSession(SESSION);

    await updateLastFinishedSessionNotes("  Boa sessão  ");

    expect((await storedLast()).notes).toBe("Boa sessão");
    expect((await storedHistory())["2026-12-01"].notes).toBe("Boa sessão");
  });

  it("clears the notes when only whitespace is sent", async () => {
    await persistLastFinishedSession({ ...SESSION, notes: "antes" });

    await updateLastFinishedSessionNotes("   ");

    expect((await storedLast()).notes).toBeNull();
  });

  it("does nothing when there is no last session or it is corrupt", async () => {
    await updateLastFinishedSessionNotes("nota");
    expect(await storedLast()).toBeNull();

    await AsyncStorage.setItem(STORAGE_KEYS.lastFinishedSession, "{not json");
    await updateLastFinishedSessionNotes("nota");
    expect(await AsyncStorage.getItem(STORAGE_KEYS.lastFinishedSession)).toBe("{not json");
  });

  it("reads the last finished session into the hook", async () => {
    await persistLastFinishedSession(SESSION);

    expect(await renderHookValue(useLastFinishedSession)).toEqual(STORED_SESSION);
  });

  it("returns no last session when nothing is stored", async () => {
    expect(await renderHookValue(useLastFinishedSession)).toBeNull();
  });

  it("reads the session history into the hook", async () => {
    await persistLastFinishedSession(SESSION);

    expect(await renderHookValue<SessionHistoryMap>(useSessionHistory)).toEqual({
      "2026-12-01": STORED_SESSION,
    });
  });

  it("returns an empty history when nothing is stored", async () => {
    expect(await renderHookValue<SessionHistoryMap>(useSessionHistory)).toEqual({});
  });
});
