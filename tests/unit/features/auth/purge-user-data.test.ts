import { useLoadHistoryStore } from "@entities/load-history/store";
import type { SessionWithSets } from "@entities/session";
import { fetchMe } from "@features/auth/api";
import { useAuthStore, validateSession } from "@features/auth/store";
import {
  persistLastFinishedSession,
  updateLastFinishedSessionNotes,
} from "@features/workout/hooks/use-last-finished-session";
import { useActiveSessionStore } from "@features/workout/store";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { ApiError } from "@shared/lib/api/client";
import { queryClient } from "@shared/lib/query/client";
import { STORAGE_KEYS } from "@shared/lib/storage/keys";
import { onUserDataPurge, purgeUserData } from "@shared/lib/storage/user-data";
import type { User } from "@/types/domain";

jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);

jest.mock("@features/auth/api", () => ({
  ...jest.requireActual("@features/auth/api"),
  logout: jest.fn().mockResolvedValue(undefined),
  fetchMe: jest.fn(),
}));

const STUDENT_A: User = {
  id: "student-a",
  email: "a@ironforge.test",
  displayName: "Aluno A",
  avatarUrl: null,
  createdAt: "2026-01-01T00:00:00.000Z",
};
const STUDENT_B: User = { ...STUDENT_A, id: "student-b", email: "b@ironforge.test" };
const TOKENS = { accessToken: "access", refreshToken: "refresh" };

const USER_KEYS = [
  STORAGE_KEYS.sessionHistory,
  `${STORAGE_KEYS.activeSession}:last-finished`,
  STORAGE_KEYS.coachAthleteRelations,
  `${STORAGE_KEYS.loadHistoryPrefix}:student-a:bench`,
];
const DEVICE_KEYS: string[] = [
  STORAGE_KEYS.onboarding,
  STORAGE_KEYS.appSettings,
  STORAGE_KEYS.hasOpenedExerciseSheet,
];

const SESSION: SessionWithSets = {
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
  sets: [],
};

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

async function seedStudentData() {
  await useAuthStore.getState().signIn(STUDENT_A, TOKENS);
  useActiveSessionStore.setState({ session: SESSION });
  useLoadHistoryStore.setState({ entries: { "student-a:bench": [] } });
  queryClient.setQueryData(["sessions"], [SESSION]);
  await AsyncStorage.multiSet([...USER_KEYS, ...DEVICE_KEYS].map((key) => [key, "{}"]));
  await flush();
}

async function storedKeys() {
  return AsyncStorage.getAllKeys();
}

describe("user data purge", () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    useAuthStore.setState({ user: null, isAuthenticated: false, dataOwnerId: null });
  });

  it("sign-out removes every user-scoped key and keeps device keys", async () => {
    await seedStudentData();

    await useAuthStore.getState().signOut();
    await flush();

    const keys = await storedKeys();
    expect(keys).toEqual(expect.arrayContaining(DEVICE_KEYS));
    expect(keys.filter((key) => !DEVICE_KEYS.includes(key))).toEqual([]);
  });

  it("sign-out resets in-memory stores and the query cache", async () => {
    await seedStudentData();

    await useAuthStore.getState().signOut();

    expect(useActiveSessionStore.getState().session).toBeNull();
    expect(useLoadHistoryStore.getState().entries).toEqual({});
    expect(queryClient.getQueryCache().getAll()).toHaveLength(0);
  });

  it("a failing removeItem still completes sign-out", async () => {
    await seedStudentData();
    jest.spyOn(AsyncStorage, "removeItem").mockRejectedValueOnce(new Error("disk"));

    await expect(useAuthStore.getState().signOut()).resolves.toBeUndefined();

    const keys = await storedKeys();
    expect(useAuthStore.getState().isAuthenticated).toBe(false);
    expect(keys.filter((key) => !DEVICE_KEYS.includes(key))).toHaveLength(1);
  });

  it("an unreadable key list still completes sign-out", async () => {
    await seedStudentData();
    jest.spyOn(AsyncStorage, "getAllKeys").mockRejectedValueOnce(new Error("disk"));

    await expect(useAuthStore.getState().signOut()).resolves.toBeUndefined();

    expect(useAuthStore.getState().isAuthenticated).toBe(false);
  });

  it("signing in as another student purges the previous student's data first", async () => {
    await seedStudentData();

    await useAuthStore.getState().signIn(STUDENT_B, TOKENS);
    await flush();

    const keys = await storedKeys();
    USER_KEYS.forEach((key) => expect(keys).not.toContain(key));
    expect(useActiveSessionStore.getState().session).toBeNull();
    const storedAuth = await AsyncStorage.getItem(STORAGE_KEYS.auth);
    expect(storedAuth).toContain("student-b");
    expect(storedAuth).not.toContain("student-a");
  });

  it("signing in again as the same student keeps the offline data", async () => {
    await seedStudentData();

    await useAuthStore.getState().signIn(STUDENT_A, TOKENS);

    expect(await storedKeys()).toContain(`${STORAGE_KEYS.loadHistoryPrefix}:student-a:bench`);
  });

  it("a 401 expiry keeps the data and the same student signing in again keeps it", async () => {
    await seedStudentData();
    jest.mocked(fetchMe).mockRejectedValueOnce(new ApiError("expired", 401, null));

    await validateSession();
    expect(useAuthStore.getState().isAuthenticated).toBe(false);
    await useAuthStore.getState().signIn(STUDENT_A, TOKENS);

    expect(await storedKeys()).toEqual(expect.arrayContaining(USER_KEYS));
    expect(useActiveSessionStore.getState().session).not.toBeNull();
  });

  it("an unreadable key list falls back to removing the known user keys", async () => {
    await seedStudentData();
    jest.spyOn(AsyncStorage, "getAllKeys").mockRejectedValueOnce(new Error("disk"));

    await useAuthStore.getState().signOut();

    const keys = await storedKeys();
    expect(keys).not.toContain(STORAGE_KEYS.sessionHistory);
    expect(keys).not.toContain(`${STORAGE_KEYS.activeSession}:last-finished`);
    expect(keys).not.toContain(STORAGE_KEYS.auth);
  });

  it("a finished session write that resumes after the purge does not restore data", async () => {
    let releaseRead: (value: string | null) => void = () => undefined;
    jest
      .spyOn(AsyncStorage, "getItem")
      .mockImplementationOnce(() => new Promise((resolve) => (releaseRead = resolve)));

    const writing = persistLastFinishedSession(SESSION);
    await flush();
    await purgeUserData();
    releaseRead(null);
    await writing;

    const keys = await storedKeys();
    expect(keys).not.toContain(STORAGE_KEYS.sessionHistory);
    expect(keys).not.toContain(`${STORAGE_KEYS.activeSession}:last-finished`);
  });

  it("legacy persisted body weight is stripped after hydration", async () => {
    await AsyncStorage.setItem(
      STORAGE_KEYS.auth,
      JSON.stringify({
        state: {
          user: STUDENT_A,
          role: "athlete",
          athleteProfile: {
            userId: "student-a",
            coachId: null,
            goal: "hypertrophy",
            experienceLevel: "intermediate",
            unitSystem: "kg",
            bodyweightKg: 82.5,
            restrictions: [],
            videoPerformerPref: "any",
            onboardingCompleted: true,
          },
          isAuthenticated: false,
          hasCompletedOnboarding: true,
          dataOwnerId: "student-a",
        },
        version: 1,
      }),
    );
    await AsyncStorage.setItem(
      STORAGE_KEYS.activeSession,
      JSON.stringify({
        state: { session: SESSION, planDay: null, currentExerciseIndex: 0 },
        version: 0,
      }),
    );

    await useAuthStore.persist.rehydrate();
    await useActiveSessionStore.persist.rehydrate();
    await flush();

    expect(await AsyncStorage.getItem(STORAGE_KEYS.auth)).not.toContain("82.5");
    expect(await AsyncStorage.getItem(STORAGE_KEYS.activeSession)).not.toContain("82.5");
  });

  it("rewriting session history strips legacy body weight from older entries", async () => {
    const legacyEntry = { ...SESSION, id: "session-0", startedAt: "2026-11-30T10:00:00.000Z" };
    await AsyncStorage.setItem(
      STORAGE_KEYS.sessionHistory,
      JSON.stringify({ "2026-11-30": legacyEntry }),
    );
    await AsyncStorage.setItem(
      `${STORAGE_KEYS.activeSession}:last-finished`,
      JSON.stringify(SESSION),
    );

    await updateLastFinishedSessionNotes("good one");

    const stored = await AsyncStorage.multiGet(await storedKeys());
    stored.forEach(([, value]) => expect(value).not.toContain("82.5"));
  });

  it("a failing reset callback still completes the purge", async () => {
    await seedStudentData();
    onUserDataPurge(() => {
      throw new Error("reset failed");
    });

    await expect(useAuthStore.getState().signOut()).resolves.toBeUndefined();

    expect(await storedKeys()).not.toContain(STORAGE_KEYS.sessionHistory);
  });

  it("body weight never reaches AsyncStorage", async () => {
    await useAuthStore.getState().signIn(STUDENT_A, TOKENS);
    useAuthStore.getState().completeOnboarding({ bodyweightKg: 82.5 });
    useActiveSessionStore.setState({ session: SESSION });
    await persistLastFinishedSession(SESSION);
    await flush();

    const stored = await AsyncStorage.multiGet(await storedKeys());
    stored.forEach(([, value]) => expect(value).not.toContain("82.5"));
    expect(useAuthStore.getState().athleteProfile?.bodyweightKg).toBe(82.5);
  });
});
