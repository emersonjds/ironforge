import AsyncStorage from "@react-native-async-storage/async-storage";
import { useAuthStore } from "@features/auth/store";
import { useActiveSessionStore } from "@features/workout/store";
import { persistLastFinishedSession } from "@features/workout/hooks/use-last-finished-session";
import { useLoadHistoryStore } from "@entities/load-history/store";
import { queryClient } from "@shared/lib/query/client";
import { STORAGE_KEYS } from "@shared/lib/storage/keys";
import type { SessionWithSets } from "@entities/session";
import type { User } from "@/types/domain";

jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);

jest.mock("@features/auth/api", () => ({
  ...jest.requireActual("@features/auth/api"),
  logout: jest.fn().mockResolvedValue(undefined),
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
