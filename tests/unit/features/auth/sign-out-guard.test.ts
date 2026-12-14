import {
  finishSessionRequest,
  logSetRequest,
  type SessionWithSets,
  type SetLog,
} from "@entities/session";
import { signOutWithSyncGuard, useSignOutWithSyncGuard } from "@features/auth/sign-out-guard";
import { useAuthStore } from "@features/auth/store";
import { useActiveSessionStore } from "@features/workout/store";
import { createElement } from "react";
import { Alert } from "react-native";
import { act, create } from "react-test-renderer";
import type { User } from "@/types/domain";

jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);

jest.mock("@features/auth/api", () => ({
  ...jest.requireActual("@features/auth/api"),
  logout: jest.fn().mockResolvedValue(undefined),
}));

jest.mock("@entities/session", () => ({
  ...jest.requireActual("@entities/session"),
  logSetRequest: jest.fn((_sessionId: string, setLog: { id: string }) =>
    Promise.resolve({ id: setLog.id }),
  ),
  finishSessionRequest: jest.fn(() => Promise.resolve({})),
  startSessionRequest: jest.fn(() => Promise.reject(new Error("offline"))),
}));

const STUDENT: User = {
  id: "student-a",
  email: "a@ironforge.test",
  displayName: "Aluno A",
  avatarUrl: null,
  createdAt: "2026-01-01T00:00:00.000Z",
};

const UNSYNCED_SET: SetLog = {
  id: "set-1",
  sessionId: "session-1",
  exerciseId: "bench",
  planExerciseId: "plan-exercise-1",
  assignedPlanId: null,
  setIndex: 0,
  type: "working",
  weight: 80,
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

const SESSION: SessionWithSets = {
  id: "session-1",
  athleteId: "student-a",
  assignedPlanId: null,
  planDayId: "day-1",
  startedAt: "2026-12-01T10:00:00.000Z",
  endedAt: null,
  bodyweightKg: null,
  notes: null,
  perceivedFatigue: null,
  syncedAt: "2026-12-01T10:00:01.000Z",
  sets: [UNSYNCED_SET],
};

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("sign-out sync guard", () => {
  const onSignedOut = jest.fn();
  let alertSpy: jest.SpyInstance;

  beforeEach(async () => {
    onSignedOut.mockClear();
    alertSpy = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
    useActiveSessionStore.setState({ session: null, pendingFinishes: [] });
    await useAuthStore
      .getState()
      .signIn(STUDENT, { accessToken: "access", refreshToken: "refresh" });
  });

  afterEach(() => alertSpy.mockRestore());

  it("signs out directly when everything is synced", async () => {
    await signOutWithSyncGuard(onSignedOut);
    await flush();

    expect(alertSpy).not.toHaveBeenCalled();
    expect(onSignedOut).toHaveBeenCalled();
    expect(useAuthStore.getState().isAuthenticated).toBe(false);
  });

  it("syncs pending sets and then signs out", async () => {
    useActiveSessionStore.setState({ session: SESSION });

    await signOutWithSyncGuard(onSignedOut);
    await flush();

    expect(logSetRequest).toHaveBeenCalled();
    expect(alertSpy).not.toHaveBeenCalled();
    expect(onSignedOut).toHaveBeenCalled();
  });

  it("retries a finished workout whose upload failed before signing out", async () => {
    jest.mocked(finishSessionRequest).mockRejectedValueOnce(new Error("offline"));
    useActiveSessionStore.setState({
      session: { ...SESSION, sets: [{ ...UNSYNCED_SET, syncedAt: SESSION.syncedAt }] },
    });
    useActiveSessionStore.getState().endSession();
    await flush();
    expect(useActiveSessionStore.getState().pendingFinishes).toHaveLength(1);

    await signOutWithSyncGuard(onSignedOut);
    await flush();

    expect(alertSpy).not.toHaveBeenCalled();
    expect(onSignedOut).toHaveBeenCalled();
  });

  it("warns before wiping workouts that could not be synced", async () => {
    jest.mocked(logSetRequest).mockRejectedValueOnce(new Error("offline"));
    useActiveSessionStore.setState({ session: SESSION });

    await signOutWithSyncGuard(onSignedOut);

    expect(alertSpy).toHaveBeenCalledWith(
      "Treinos não sincronizados",
      "Você tem treinos que ainda não foram enviados. Se sair agora, eles serão apagados deste aparelho.",
      [
        expect.objectContaining({ text: "Cancelar", style: "cancel" }),
        expect.objectContaining({ text: "Sair mesmo assim", style: "destructive" }),
      ],
    );
    expect(onSignedOut).not.toHaveBeenCalled();
    expect(useAuthStore.getState().isAuthenticated).toBe(true);
  });

  it("cancel keeps the session and signing out anyway wipes it", async () => {
    jest.mocked(logSetRequest).mockRejectedValueOnce(new Error("offline"));
    useActiveSessionStore.setState({ session: SESSION });
    await signOutWithSyncGuard(onSignedOut);
    const [, , buttons] = alertSpy.mock.calls[0];
    const [cancel, signOutAnyway] = buttons;

    cancel.onPress?.();
    expect(useAuthStore.getState().isAuthenticated).toBe(true);
    expect(useActiveSessionStore.getState().session).not.toBeNull();

    signOutAnyway.onPress();
    await flush();
    expect(onSignedOut).toHaveBeenCalled();
    expect(useAuthStore.getState().isAuthenticated).toBe(false);
    expect(useActiveSessionStore.getState().session).toBeNull();
  });
});

describe("useSignOutWithSyncGuard", () => {
  it("reports syncing while pending workouts upload", async () => {
    const onSignedOut = jest.fn();
    const realSync = useActiveSessionStore.getState().syncPendingWork;
    let finishSync: (synced: boolean) => void = () => undefined;
    useActiveSessionStore.setState({
      syncPendingWork: () => new Promise((resolve) => (finishSync = resolve)),
    });
    let guard: ReturnType<typeof useSignOutWithSyncGuard> | undefined;
    const Probe = () => {
      guard = useSignOutWithSyncGuard(onSignedOut);
      return null;
    };
    await act(async () => {
      create(createElement(Probe));
    });
    expect(guard?.syncing).toBe(false);

    let pendingSignOut: Promise<void> | undefined;
    await act(async () => {
      pendingSignOut = guard?.signOut();
    });
    expect(guard?.syncing).toBe(true);

    await act(async () => {
      finishSync(true);
      await pendingSignOut;
    });
    expect(guard?.syncing).toBe(false);
    expect(onSignedOut).toHaveBeenCalled();
    useActiveSessionStore.setState({ syncPendingWork: realSync });
  });
});
