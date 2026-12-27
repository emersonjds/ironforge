import { useLoadHistoryStore } from "@entities/load-history";
import type { AssignedPlan, PlanDay } from "@entities/plan";
import {
  type ApiSession,
  type ApiSetLog,
  deleteSetRequest,
  fetchResumableSession,
  finishSessionRequest,
  logSetRequest,
  startSessionRequest,
  updateSetRequest,
} from "@entities/session";
import { reconcileActiveSession, useActiveSessionStore } from "@features/workout/store";
import { ApiError } from "@shared/lib/api/client";
import { queryClient } from "@shared/lib/query/client";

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
const fetchResumableMock = fetchResumableSession as jest.MockedFunction<
  typeof fetchResumableSession
>;

const PLAN_DAY: PlanDay = {
  id: "day-1",
  slotLabel: "A",
  slotIndex: 0,
  name: "Peito e tríceps",
  targetDaysOfWeek: [],
  exercises: [],
};

function flush() {
  return new Promise((resolve) => setImmediate(resolve));
}

function apiSessionFor(planDay: PlanDay, id = "server-session-1"): ApiSession {
  return {
    id,
    athleteId: "athlete-1",
    assignedPlanId: null,
    planDayId: planDay.id,
    startedAt: "2026-08-27T10:00:00.000Z",
    endedAt: null,
    bodyweightKg: null,
    perceivedFatigue: null,
    notes: null,
    version: 1,
    createdAt: "2026-08-27T10:00:00.000Z",
    updatedAt: "2026-08-27T10:00:00.000Z",
  };
}

function apiSetFor(overrides: Partial<ApiSetLog> = {}): ApiSetLog {
  return {
    id: overrides.id ?? "server-set-1",
    sessionId: "server-session-1",
    exerciseId: "ex-1",
    planExerciseId: "pe-1",
    assignedPlanId: null,
    setIndex: 0,
    type: "working",
    weight: 100,
    reps: 8,
    rir: 2,
    restTakenSeconds: 90,
    completedAt: "2026-08-27T10:05:00.000Z",
    notes: null,
    editedAt: null,
    originalWeight: null,
    version: 1,
    createdAt: "2026-08-27T10:05:00.000Z",
    updatedAt: "2026-08-27T10:05:00.000Z",
    ...overrides,
  };
}

function draftSet(setIndex = 1) {
  return {
    planExerciseId: "pe-1",
    exerciseId: "ex-1",
    setIndex,
    weight: 100,
    reps: 8,
    rir: 2,
    restTakenSeconds: 90,
  };
}

describe("useActiveSessionStore — sincronização com a api", () => {
  beforeEach(() => {
    startSessionMock.mockReset();
    finishSessionMock.mockReset();
    logSetMock.mockReset();
    updateSetMock.mockReset();
    deleteSetMock.mockReset();
    fetchResumableMock.mockReset();
    useActiveSessionStore.setState({
      session: null,
      planDay: null,
      currentExerciseIndex: 0,
      pendingAction: null,
    });
  });

  describe("startSession", () => {
    it("cria a sessão local na hora, com uuid real, sem esperar a api", () => {
      startSessionMock.mockReturnValue(new Promise(() => {}));

      useActiveSessionStore.getState().startSession(PLAN_DAY, "athlete-1");

      const session = useActiveSessionStore.getState().session;
      expect(session).not.toBeNull();
      expect(session?.id).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
      );
      expect(session?.syncedAt).toBeNull();
      expect(startSessionMock).toHaveBeenCalledTimes(1);
    });

    it("ao resolver, adota o id real do servidor e realoca os sets já registrados no meio tempo", async () => {
      let resolveCreate!: (value: ApiSession) => void;
      startSessionMock.mockReturnValue(
        new Promise((resolve) => {
          resolveCreate = resolve;
        }),
      );
      logSetMock.mockReturnValue(new Promise(() => {}));

      useActiveSessionStore.getState().startSession(PLAN_DAY, "athlete-1");
      const localId = useActiveSessionStore.getState().session!.id;

      useActiveSessionStore.getState().logSet(draftSet());
      expect(useActiveSessionStore.getState().session!.sets).toHaveLength(1);

      resolveCreate(apiSessionFor(PLAN_DAY));
      await flush();

      const session = useActiveSessionStore.getState().session!;
      expect(session.id).toBe("server-session-1");
      expect(session.id).not.toBe(localId);
      expect(session.sets[0]!.sessionId).toBe("server-session-1");
    });
  });

  describe("logSet", () => {
    it("grava local na hora e sincroniza depois, marcando syncedAt quando a api confirma", async () => {
      startSessionMock.mockResolvedValue(apiSessionFor(PLAN_DAY));
      logSetMock.mockImplementation((sessionId, sentSet) =>
        Promise.resolve(apiSetFor({ id: sentSet.id, sessionId })),
      );

      useActiveSessionStore.getState().startSession(PLAN_DAY, "athlete-1");
      await flush();

      const logged = useActiveSessionStore.getState().logSet(draftSet(1));
      expect(logged.syncedAt).toBeNull();

      await flush();

      expect(logSetMock).toHaveBeenCalledTimes(1);
      const [sessionId, sentSet] = logSetMock.mock.calls[0]!;
      expect(sessionId).toBe("server-session-1");
      expect(sentSet.setIndex).toBe(1);

      const persisted = useActiveSessionStore.getState().session!.sets[0]!;
      expect(persisted.syncedAt).not.toBeNull();
    });

    it("erro da api no meio do treino não perde a série já registrada localmente", async () => {
      startSessionMock.mockResolvedValue(apiSessionFor(PLAN_DAY));
      logSetMock.mockRejectedValue(new Error("network down"));

      useActiveSessionStore.getState().startSession(PLAN_DAY, "athlete-1");
      await flush();

      useActiveSessionStore.getState().logSet(draftSet(1));
      await flush();

      const session = useActiveSessionStore.getState().session!;
      expect(session.sets).toHaveLength(1);
      expect(session.sets[0]!.syncedAt).toBeNull();
    });
  });

  describe("editSet", () => {
    it("atualiza local na hora e dispara PATCH /sets/{id}", async () => {
      startSessionMock.mockResolvedValue(apiSessionFor(PLAN_DAY));
      logSetMock.mockResolvedValue(apiSetFor());
      updateSetMock.mockResolvedValue(apiSetFor({ weight: 105 }));

      useActiveSessionStore.getState().startSession(PLAN_DAY, "athlete-1");
      await flush();
      const logged = useActiveSessionStore.getState().logSet(draftSet(1));
      await flush();

      useActiveSessionStore.getState().editSet(logged.id, { weight: 105 });

      const editedLocally = useActiveSessionStore.getState().session!.sets[0]!;
      expect(editedLocally.weight).toBe(105);
      expect(editedLocally.editedAt).not.toBeNull();
      expect(editedLocally.originalWeight).toBe(100);

      await flush();
      expect(updateSetMock).toHaveBeenCalledWith(
        logged.id,
        expect.objectContaining({ weight: 105 }),
      );
    });
  });

  describe("deleteSet e removeLastSet", () => {
    it("deleteSet remove local na hora e dispara DELETE /sets/{id}", async () => {
      startSessionMock.mockResolvedValue(apiSessionFor(PLAN_DAY));
      logSetMock.mockResolvedValue(apiSetFor());
      deleteSetMock.mockResolvedValue(undefined);

      useActiveSessionStore.getState().startSession(PLAN_DAY, "athlete-1");
      await flush();
      const logged = useActiveSessionStore.getState().logSet(draftSet(1));
      await flush();

      useActiveSessionStore.getState().deleteSet(logged.id);

      expect(useActiveSessionStore.getState().setsForExercise("pe-1")).toHaveLength(0);
      await flush();
      expect(deleteSetMock).toHaveBeenCalledWith(logged.id);
      expect(useActiveSessionStore.getState().session!.sets).toHaveLength(0);
    });

    it("removeLastSet remove a última série do exercício e sincroniza a exclusão", async () => {
      startSessionMock.mockResolvedValue(apiSessionFor(PLAN_DAY));
      logSetMock.mockResolvedValue(apiSetFor());
      deleteSetMock.mockResolvedValue(undefined);

      useActiveSessionStore.getState().startSession(PLAN_DAY, "athlete-1");
      await flush();
      const logged = useActiveSessionStore.getState().logSet(draftSet(1));
      await flush();

      useActiveSessionStore.getState().removeLastSet("pe-1");

      expect(useActiveSessionStore.getState().setsForExercise("pe-1")).toHaveLength(0);
      await flush();
      expect(deleteSetMock).toHaveBeenCalledWith(logged.id);
      expect(useActiveSessionStore.getState().session!.sets).toHaveLength(0);
    });
  });

  describe("endSession", () => {
    it("encerra local na hora e sincroniza em segundo plano com o id real", async () => {
      startSessionMock.mockResolvedValue(apiSessionFor(PLAN_DAY));
      finishSessionMock.mockResolvedValue(apiSessionFor(PLAN_DAY, "server-session-1"));

      useActiveSessionStore.getState().startSession(PLAN_DAY, "athlete-1");
      await flush();

      const finished = useActiveSessionStore.getState().endSession();

      expect(finished?.endedAt).not.toBeNull();
      expect(useActiveSessionStore.getState().session).toBeNull();

      await flush();
      expect(finishSessionMock).toHaveBeenCalledWith(
        "server-session-1",
        expect.objectContaining({ endedAt: finished!.endedAt }),
      );
    });

    it("falha da api ao finalizar não afeta o encerramento local", async () => {
      startSessionMock.mockResolvedValue(apiSessionFor(PLAN_DAY));
      finishSessionMock.mockRejectedValue(new Error("network down"));

      useActiveSessionStore.getState().startSession(PLAN_DAY, "athlete-1");
      await flush();

      const finished = useActiveSessionStore.getState().endSession();

      expect(finished).not.toBeNull();
      await flush();
    });
  });

  describe("adoptResumableSession", () => {
    it("instala a sessão do servidor quando não há sessão local ativa", () => {
      const detail = { ...apiSessionFor(PLAN_DAY), sets: [apiSetFor()] };

      useActiveSessionStore.getState().adoptResumableSession(detail, PLAN_DAY);

      const session = useActiveSessionStore.getState().session!;
      expect(session.id).toBe("server-session-1");
      expect(session.sets).toHaveLength(1);
      expect(session.sets[0]!.setIndex).toBe(1);
      expect(useActiveSessionStore.getState().planDay?.id).toBe(PLAN_DAY.id);
    });

    it("não sobrescreve uma sessão local já em andamento", () => {
      startSessionMock.mockReturnValue(new Promise(() => {}));
      useActiveSessionStore.getState().startSession(PLAN_DAY, "athlete-1");
      const localId = useActiveSessionStore.getState().session!.id;

      const detail = { ...apiSessionFor(PLAN_DAY, "server-session-2"), sets: [] };
      useActiveSessionStore.getState().adoptResumableSession(detail, PLAN_DAY);

      expect(useActiveSessionStore.getState().session!.id).toBe(localId);
    });
  });

  describe("reconcileActiveSession", () => {
    const ASSIGNMENTS: AssignedPlan[] = [
      {
        id: "assigned-1",
        athleteId: "athlete-1",
        coachId: "coach-1",
        templateId: null,
        name: "Plano ativo",
        weeks: 8,
        startDate: "2026-08-01",
        status: "active",
        days: [PLAN_DAY],
        weekConfigs: [],
        weekVisibility: "current_and_next",
        coachNotes: null,
        version: 1,
        deletedAt: null,
        createdAt: "2026-08-01T00:00:00.000Z",
        syncedAt: null,
      },
    ];

    it("sem sessão resumível no servidor: não faz nada", async () => {
      fetchResumableMock.mockResolvedValue(null);

      await reconcileActiveSession(ASSIGNMENTS);

      expect(useActiveSessionStore.getState().session).toBeNull();
    });

    it("sessão aberta no servidor: retoma com o plano correspondente", async () => {
      fetchResumableMock.mockResolvedValue({ ...apiSessionFor(PLAN_DAY), sets: [apiSetFor()] });

      await reconcileActiveSession(ASSIGNMENTS);

      const session = useActiveSessionStore.getState().session!;
      expect(session.id).toBe("server-session-1");
      expect(session.sets).toHaveLength(1);
      expect(useActiveSessionStore.getState().planDay?.id).toBe(PLAN_DAY.id);
    });

    it("sessão aberta mas sem o dia do plano nos assignments: não retoma", async () => {
      fetchResumableMock.mockResolvedValue({
        ...apiSessionFor(PLAN_DAY, "server-session-orphan"),
        planDayId: "day-inexistente",
        sets: [],
      });

      await reconcileActiveSession(ASSIGNMENTS);

      expect(useActiveSessionStore.getState().session).toBeNull();
    });

    it("já há sessão local ativa: não consulta a api", async () => {
      startSessionMock.mockReturnValue(new Promise(() => {}));
      useActiveSessionStore.getState().startSession(PLAN_DAY, "athlete-1");

      await reconcileActiveSession(ASSIGNMENTS);

      expect(fetchResumableMock).not.toHaveBeenCalled();
    });

    it("erro de rede: não derruba o boot, apenas segue sem sessão resumida", async () => {
      fetchResumableMock.mockRejectedValue(new Error("network down"));

      await expect(reconcileActiveSession(ASSIGNMENTS)).resolves.toBeUndefined();
      expect(useActiveSessionStore.getState().session).toBeNull();
    });
  });
});

describe("useActiveSessionStore — pending finish retry", () => {
  const LOCAL_SET = {
    id: "set-local-1",
    sessionId: "local-session-1",
    exerciseId: "ex-1",
    planExerciseId: "pe-1",
    assignedPlanId: null,
    setIndex: 1,
    type: "working" as const,
    weight: 100,
    reps: 8,
    rir: 2,
    restTakenSeconds: 90,
    completedAt: "2026-08-27T10:05:00.000Z",
    notes: null,
    editedAt: null,
    originalWeight: null,
    deletedAt: null,
    syncedAt: null,
  };
  const FINISHED = {
    id: "local-session-1",
    athleteId: "athlete-1",
    assignedPlanId: null,
    planDayId: PLAN_DAY.id,
    startedAt: "2026-08-27T10:00:00.000Z",
    endedAt: "2026-08-27T11:00:00.000Z",
    bodyweightKg: null,
    notes: null,
    perceivedFatigue: null,
    syncedAt: null,
    sets: [LOCAL_SET],
  };
  const ACTIVE = { ...FINISHED, endedAt: null, syncedAt: "2026-08-27T10:00:01.000Z" };
  const echoSet = () =>
    logSetMock.mockImplementation((sessionId, sentSet) =>
      Promise.resolve(apiSetFor({ id: sentSet.id, sessionId })),
    );

  beforeEach(async () => {
    startSessionMock.mockResolvedValue(apiSessionFor(PLAN_DAY, "settled-session"));
    useActiveSessionStore.getState().startSession(PLAN_DAY, "athlete-1");
    await flush();
    startSessionMock.mockReset();
    finishSessionMock.mockReset();
    logSetMock.mockReset();
    updateSetMock.mockReset();
    deleteSetMock.mockReset();
    useActiveSessionStore.setState({ session: null, planDay: null, pendingFinishes: [] });
  });

  it("refreshes the cached sessions only after the API confirms the finish", async () => {
    const invalidate = jest.spyOn(queryClient, "invalidateQueries").mockResolvedValue();
    startSessionMock.mockResolvedValue(apiSessionFor(PLAN_DAY, "server-1"));
    finishSessionMock.mockRejectedValueOnce(new Error("offline"));
    useActiveSessionStore.getState().startSession(PLAN_DAY, "athlete-1");
    await flush();
    useActiveSessionStore.getState().endSession();
    await flush();
    expect(invalidate).not.toHaveBeenCalled();

    finishSessionMock.mockResolvedValue(apiSessionFor(PLAN_DAY, "server-1"));
    await useActiveSessionStore.getState().syncPendingWork();
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["sessions"] });
    invalidate.mockRestore();
  });

  it("marks the set synced inside the pending finish even when the finish fails", async () => {
    echoSet();
    finishSessionMock.mockRejectedValue(new Error("offline"));
    useActiveSessionStore.setState({
      pendingFinishes: [{ ...FINISHED, serverSessionId: "server-session-1" }],
    });

    await expect(useActiveSessionStore.getState().syncPendingWork()).resolves.toBe(false);

    expect(useActiveSessionStore.getState().pendingFinishes[0]!.sets[0]!.syncedAt).not.toBeNull();
  });

  it("uploads the rest of the workout and keeps the set the API rejects as invalid", async () => {
    const [firstSet] = FINISHED.sets;
    const rejected = { ...firstSet!, id: "set-rejected" };
    const accepted = { ...firstSet!, id: "set-accepted" };
    echoSet();
    logSetMock.mockRejectedValueOnce(new ApiError("invalid", 422, "VALIDATION_ERROR"));
    finishSessionMock.mockResolvedValue(apiSessionFor(PLAN_DAY, "server-session-1"));
    useActiveSessionStore.setState({
      pendingFinishes: [
        { ...FINISHED, sets: [rejected, accepted], serverSessionId: "server-session-1" },
      ],
    });

    await expect(useActiveSessionStore.getState().syncPendingWork()).resolves.toBe(false);

    expect(logSetMock.mock.calls.map(([, sentSet]) => sentSet.id)).toEqual([
      "set-rejected",
      "set-accepted",
    ]);
    expect(finishSessionMock).toHaveBeenCalledTimes(1);
    const [kept] = useActiveSessionStore.getState().pendingFinishes;
    expect(kept!.sets.map((setLog) => [setLog.id, setLog.syncedAt !== null])).toEqual([
      ["set-rejected", false],
      ["set-accepted", true],
    ]);

    await expect(useActiveSessionStore.getState().syncPendingWork()).resolves.toBe(true);
    expect(useActiveSessionStore.getState().pendingFinishes).toEqual([]);
  });

  it("keeps a rejected edit unsynced without blocking the next set", async () => {
    const [firstSet] = ACTIVE.sets;
    updateSetMock.mockRejectedValue(new ApiError("invalid", 422, "VALIDATION_ERROR"));
    echoSet();
    useActiveSessionStore.setState({
      session: {
        ...ACTIVE,
        sets: [
          { ...firstSet!, id: "set-edited", editedAt: "2026-08-27T10:05:00.000Z", syncedAt: null },
          { ...firstSet!, id: "set-next", syncedAt: null },
        ],
      },
    });

    await expect(useActiveSessionStore.getState().syncPendingWork()).resolves.toBe(false);

    const [edited, next] = useActiveSessionStore.getState().session!.sets;
    expect(edited!.syncedAt).toBeNull();
    expect(next!.syncedAt).not.toBeNull();
  });

  it("treats SET_ALREADY_EXISTS as synced", async () => {
    logSetMock.mockRejectedValue(new ApiError("exists", 409, "SET_ALREADY_EXISTS"));
    useActiveSessionStore.setState({ session: ACTIVE });

    await expect(useActiveSessionStore.getState().syncPendingWork()).resolves.toBe(true);

    expect(useActiveSessionStore.getState().session!.sets[0]!.syncedAt).not.toBeNull();
  });

  it("replays a whole offline workout oldest first, one set at a time, each set once", async () => {
    useActiveSessionStore.setState({ session: { ...ACTIVE, sets: [] } });
    logSetMock.mockRejectedValue(new Error("offline"));
    const loggedIds = [1, 2, 3].map(
      (setIndex) => useActiveSessionStore.getState().logSet(draftSet(setIndex)).id,
    );
    await flush();
    logSetMock.mockReset();

    echoSet();
    let releaseFirst = () => {};
    logSetMock.mockImplementationOnce(
      (sessionId, sentSet) =>
        new Promise((resolve) => {
          releaseFirst = () => resolve(apiSetFor({ id: sentSet.id, sessionId }));
        }),
    );
    const sync = useActiveSessionStore.getState().syncPendingWork();
    await flush();
    expect(logSetMock).toHaveBeenCalledTimes(1);

    releaseFirst();
    await expect(sync).resolves.toBe(true);
    expect(logSetMock.mock.calls.map(([, sentSet]) => sentSet.id)).toEqual(loggedIds);
  });

  it("retries the pending sets once the next set goes through", async () => {
    useActiveSessionStore.setState({ session: { ...ACTIVE, sets: [LOCAL_SET] } });
    echoSet();

    useActiveSessionStore.getState().logSet(draftSet(2));
    for (let tick = 0; tick < 5; tick += 1) await flush();

    expect(logSetMock.mock.calls.map(([, sentSet]) => sentSet.id)).toContain(LOCAL_SET.id);
    expect(
      useActiveSessionStore.getState().session!.sets.every((setLog) => setLog.syncedAt !== null),
    ).toBe(true);
  });

  it("keeps the local values when the retried POST answers 409 after an offline edit", async () => {
    const editedOffline = {
      ...LOCAL_SET,
      weight: 105,
      editedAt: "2026-08-27T10:06:00.000Z",
      createdOnServer: false,
    };
    useActiveSessionStore.setState({ session: { ...ACTIVE, sets: [editedOffline] } });
    logSetMock.mockRejectedValue(new ApiError("exists", 409, "SET_ALREADY_EXISTS"));
    updateSetMock.mockResolvedValue(apiSetFor({ id: editedOffline.id, weight: 105 }));

    await expect(useActiveSessionStore.getState().syncPendingWork()).resolves.toBe(true);

    expect(updateSetMock).toHaveBeenCalledWith(
      editedOffline.id,
      expect.objectContaining({ weight: 105 }),
    );
  });

  it("creates the server session first when its id is unknown and keeps the id for the next retry", async () => {
    startSessionMock.mockResolvedValue(apiSessionFor(PLAN_DAY, "server-9"));
    logSetMock.mockRejectedValueOnce(new Error("offline"));
    finishSessionMock.mockResolvedValue(apiSessionFor(PLAN_DAY, "server-9"));
    useActiveSessionStore.setState({ pendingFinishes: [{ ...FINISHED, serverSessionId: null }] });

    await useActiveSessionStore.getState().syncPendingWork();
    expect(startSessionMock).toHaveBeenCalledWith({
      assignedPlanId: null,
      planDayId: PLAN_DAY.id,
      startedAt: FINISHED.startedAt,
    });
    expect(useActiveSessionStore.getState().pendingFinishes[0]!.serverSessionId).toBe("server-9");

    echoSet();
    await expect(useActiveSessionStore.getState().syncPendingWork()).resolves.toBe(true);
    expect(startSessionMock).toHaveBeenCalledTimes(1);
    expect(logSetMock).toHaveBeenLastCalledWith(
      "server-9",
      expect.objectContaining({ id: LOCAL_SET.id }),
    );
    expect(finishSessionMock).toHaveBeenCalledWith("server-9", expect.anything());
    expect(useActiveSessionStore.getState().pendingFinishes).toHaveLength(0);
  });

  it("stores the server id on the pending finish when the start resolves after the workout ended", async () => {
    let resolveStart: (session: ApiSession) => void = () => undefined;
    startSessionMock.mockReturnValue(new Promise((resolve) => (resolveStart = resolve)));
    finishSessionMock.mockRejectedValue(new Error("offline"));
    useActiveSessionStore.getState().startSession(PLAN_DAY, "athlete-1");
    useActiveSessionStore.getState().endSession();

    resolveStart(apiSessionFor(PLAN_DAY, "server-7"));
    await flush();

    expect(useActiveSessionStore.getState().pendingFinishes[0]!.serverSessionId).toBe("server-7");
  });

  it("posts a set that never reached the server even after it was edited", async () => {
    logSetMock.mockRejectedValueOnce(new Error("offline"));
    startSessionMock.mockResolvedValue(apiSessionFor(PLAN_DAY));
    useActiveSessionStore.getState().startSession(PLAN_DAY, "athlete-1");
    await flush();
    const logged = useActiveSessionStore.getState().logSet(draftSet(1));
    await flush();
    echoSet();

    useActiveSessionStore.getState().editSet(logged.id, { weight: 105 });
    await flush();

    expect(updateSetMock).not.toHaveBeenCalled();
    expect(logSetMock).toHaveBeenLastCalledWith(
      "server-session-1",
      expect.objectContaining({ weight: 105 }),
    );
    expect(useActiveSessionStore.getState().session!.sets[0]!.syncedAt).not.toBeNull();
  });

  it("falls back to POST when the PATCH answers 404", async () => {
    updateSetMock.mockRejectedValue(new ApiError("not found", 404, "SET_NOT_FOUND"));
    echoSet();
    useActiveSessionStore.setState({
      session: {
        ...ACTIVE,
        id: "settled-session",
        sets: [{ ...LOCAL_SET, editedAt: "2026-08-27T10:06:00.000Z" }],
      },
    });

    await expect(useActiveSessionStore.getState().syncPendingWork()).resolves.toBe(true);

    expect(logSetMock).toHaveBeenCalledWith(
      "settled-session",
      expect.objectContaining({ id: LOCAL_SET.id }),
    );
  });

  it("runs a single sync when called concurrently", async () => {
    echoSet();
    useActiveSessionStore.setState({ session: ACTIVE });

    const [first, second] = await Promise.all([
      useActiveSessionStore.getState().syncPendingWork(),
      useActiveSessionStore.getState().syncPendingWork(),
    ]);

    expect([first, second]).toEqual([true, true]);
    expect(logSetMock).toHaveBeenCalledTimes(1);
  });

  describe("edit while the first POST is in flight", () => {
    let resolvePost: (apiSet: ApiSetLog) => void = () => undefined;
    let rejectPost: (error: Error) => void = () => undefined;

    const logSlowSet = async () => {
      startSessionMock.mockResolvedValue(apiSessionFor(PLAN_DAY));
      logSetMock
        .mockReturnValueOnce(
          new Promise((resolve, reject) => {
            resolvePost = resolve;
            rejectPost = reject;
          }),
        )
        .mockReturnValue(new Promise(() => {}));
      updateSetMock.mockResolvedValue(apiSetFor({ weight: 105 }));
      useActiveSessionStore.getState().startSession(PLAN_DAY, "athlete-1");
      await flush();
      return useActiveSessionStore.getState().logSet(draftSet(1));
    };

    it("sends the edit as a PATCH when the POST answers and ends synced", async () => {
      const logged = await logSlowSet();
      useActiveSessionStore.getState().editSet(logged.id, { weight: 105 });

      resolvePost(apiSetFor({ id: logged.id }));
      await flush();

      expect(updateSetMock).toHaveBeenCalledWith(
        logged.id,
        expect.objectContaining({ weight: 105 }),
      );
      const setLog = useActiveSessionStore.getState().session!.sets[0]!;
      expect(setLog.syncedAt).not.toBeNull();
      expect(setLog.weight).toBe(105);
    });

    it("sends no PATCH when the set was not edited", async () => {
      const logged = await logSlowSet();

      resolvePost(apiSetFor({ id: logged.id }));
      await flush();

      expect(updateSetMock).not.toHaveBeenCalled();
      expect(useActiveSessionStore.getState().session!.sets[0]!.syncedAt).not.toBeNull();
    });

    it("keeps the edited set unsynced and not created when the POST fails, then retries the POST", async () => {
      const logged = await logSlowSet();
      logSetMock.mockRejectedValue(new Error("offline"));
      useActiveSessionStore.getState().editSet(logged.id, { weight: 105 });

      rejectPost(new Error("offline"));
      await flush();

      const pending = useActiveSessionStore.getState().session!.sets[0]!;
      expect(pending.syncedAt).toBeNull();
      expect(pending.createdOnServer).toBe(false);

      echoSet();
      await expect(useActiveSessionStore.getState().syncPendingWork()).resolves.toBe(true);
      expect(updateSetMock).not.toHaveBeenCalled();
      expect(logSetMock).toHaveBeenLastCalledWith(
        "server-session-1",
        expect.objectContaining({ weight: 105 }),
      );
    });

    it("sends the edit as a PATCH for a set inside a pending finish", async () => {
      const logged = await logSlowSet();
      useActiveSessionStore.getState().editSet(logged.id, { weight: 105 });
      useActiveSessionStore.getState().endSession();

      resolvePost(apiSetFor({ id: logged.id }));
      await flush();

      expect(updateSetMock).toHaveBeenCalledWith(
        logged.id,
        expect.objectContaining({ weight: 105 }),
      );
      expect(useActiveSessionStore.getState().pendingFinishes).toEqual([]);
    });

    it("sends the DELETE once the POST answers when the set is deleted in flight", async () => {
      deleteSetMock.mockResolvedValue(undefined);
      const logged = await logSlowSet();
      await flush();

      useActiveSessionStore.getState().deleteSet(logged.id);
      await flush();
      expect(deleteSetMock).not.toHaveBeenCalled();
      expect(useActiveSessionStore.getState().setsForExercise("pe-1")).toEqual([]);

      resolvePost(apiSetFor({ id: logged.id }));
      await flush();

      expect(deleteSetMock).toHaveBeenCalledWith(logged.id);
      expect(useActiveSessionStore.getState().session!.sets).toEqual([]);
    });
  });

  describe("delete while offline", () => {
    const SYNCED_SET = {
      ...LOCAL_SET,
      syncedAt: "2026-08-27T10:05:01.000Z",
      createdOnServer: true,
    };

    it("keeps a hidden, persisted tombstone for a synced set and sends the DELETE when back online", async () => {
      useActiveSessionStore.setState({
        session: { ...ACTIVE, sets: [SYNCED_SET] },
        planDay: PLAN_DAY,
      });
      deleteSetMock.mockRejectedValueOnce(new Error("offline"));

      useActiveSessionStore.getState().deleteSet(SYNCED_SET.id);
      await flush();
      await useActiveSessionStore.persist.rehydrate();

      const [tombstone] = useActiveSessionStore.getState().session!.sets;
      expect(tombstone!.deletedAt).not.toBeNull();
      expect(tombstone!.syncedAt).toBeNull();
      expect(useActiveSessionStore.getState().setsForExercise("pe-1")).toEqual([]);

      deleteSetMock.mockResolvedValue(undefined);
      await expect(useActiveSessionStore.getState().syncPendingWork()).resolves.toBe(true);
      expect(deleteSetMock).toHaveBeenCalledTimes(2);
      expect(logSetMock).not.toHaveBeenCalled();
      expect(useActiveSessionStore.getState().session!.sets).toEqual([]);
    });

    it("clears the tombstone when the DELETE answers 404", async () => {
      useActiveSessionStore.setState({ session: { ...ACTIVE, sets: [SYNCED_SET] } });
      deleteSetMock.mockRejectedValue(new ApiError("not found", 404, "SET_NOT_FOUND"));

      useActiveSessionStore.getState().deleteSet(SYNCED_SET.id);
      await flush();

      expect(useActiveSessionStore.getState().session!.sets).toEqual([]);
    });

    it("never sends a POST or a DELETE for a set the server never saw", async () => {
      useActiveSessionStore.setState({ session: { ...ACTIVE, sets: [] } });
      echoSet();

      const logged = useActiveSessionStore.getState().logSet(draftSet(1));
      useActiveSessionStore.getState().deleteSet(logged.id);
      await flush();
      await expect(useActiveSessionStore.getState().syncPendingWork()).resolves.toBe(true);

      expect(logSetMock).not.toHaveBeenCalled();
      expect(deleteSetMock).not.toHaveBeenCalled();
      expect(useActiveSessionStore.getState().session!.sets).toEqual([]);
    });

    it("hides the deleted set from the load history", async () => {
      useActiveSessionStore.setState({ session: { ...ACTIVE, sets: [] } });
      echoSet();
      deleteSetMock.mockRejectedValue(new Error("offline"));
      const logged = useActiveSessionStore.getState().logSet(draftSet(1));
      await flush();

      useActiveSessionStore.getState().deleteSet(logged.id);
      await flush();

      const entryIds = useLoadHistoryStore
        .getState()
        .getEntriesFor("athlete-1", logged.exerciseId)
        .map((entry) => entry.id);
      expect(entryIds).not.toContain(logged.id);
    });

    it("sends the DELETE for a tombstone inside a pending finish instead of a POST", async () => {
      const tombstone = {
        ...LOCAL_SET,
        createdOnServer: true,
        deletedAt: "2026-08-27T10:07:00.000Z",
      };
      useActiveSessionStore.setState({
        pendingFinishes: [{ ...FINISHED, serverSessionId: "server-session-1", sets: [tombstone] }],
      });
      deleteSetMock.mockResolvedValue(undefined);
      finishSessionMock.mockResolvedValue(apiSessionFor(PLAN_DAY));

      await expect(useActiveSessionStore.getState().syncPendingWork()).resolves.toBe(true);

      expect(deleteSetMock).toHaveBeenCalledWith(tombstone.id);
      expect(logSetMock).not.toHaveBeenCalled();
      expect(useActiveSessionStore.getState().pendingFinishes).toEqual([]);
    });
  });
});
