import { useLoadHistoryStore } from "@entities/load-history";
import type { AssignedPlan } from "@entities/plan";
import { PlanDaySchema } from "@entities/plan";
import {
  type ApiSessionDetail,
  deleteSetRequest,
  fetchResumableSession,
  finishSessionRequest,
  logSetRequest,
  mapApiSessionToLocal,
  mapApiSetToLocal,
  SessionWithSetsSchema,
  SetLogSchema,
  startSessionRequest,
  updateSetRequest,
} from "@entities/session";
import { STORAGE_KEYS } from "@lib/storage/keys";
import { onSignOutSync, onUserDataPurge } from "@lib/storage/user-data";
import { randomUuidV4 } from "@lib/utils/uuid";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { ApiError } from "@shared/lib/api/client";
import { queryClient } from "@shared/lib/query/client";
import { z } from "zod";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { PlanDay, Session, SetLog } from "@/types/domain";

const recordLoadHistory = (setLog: SetLog, athleteId: string): void => {
  useLoadHistoryStore
    .getState()
    .upsert({
      id: setLog.id,
      athleteId,
      exerciseId: setLog.exerciseId,
      weight: setLog.weight,
      reps: setLog.reps,
      rir: setLog.rir,
      setType: "working",
      performedAt: setLog.completedAt,
      sessionId: setLog.sessionId,
      invalidatedAt: null,
      invalidationReason: null,
    })
    .catch(() => {});
};

export interface DraftSetInput {
  planExerciseId: string;
  exerciseId: string;
  setIndex: number;
  weight: number;
  reps: number;
  rir: number | null;
  restTakenSeconds: number | null;
  notes?: string | null;
}

export interface EditSetPatch {
  weight?: number;
  reps?: number;
  rir?: number | null;
  restTakenSeconds?: number | null;
  notes?: string | null;
}

type LocalSet = SetLog & { createdOnServer?: boolean };

interface SessionWithSets extends Session {
  sets: LocalSet[];
}

interface PendingFinish extends SessionWithSets {
  serverSessionId: string | null;
}

const LocalSessionSchema = SessionWithSetsSchema.extend({
  sets: z.array(SetLogSchema.extend({ createdOnServer: z.boolean().optional() })).default([]),
});
const PendingFinishSchema = LocalSessionSchema.extend({
  serverSessionId: z.string().nullable().default(null),
});

const isApiStatus = (error: unknown, status: number): boolean =>
  error instanceof ApiError && error.status === status;

let inFlightSync: Promise<boolean> | null = null;
const postsInFlight = new Set<string>();
const rejectedSetIds = new Set<string>();

const rejectIfInvalid = (setId: string, error: unknown): false => {
  if (isApiStatus(error, 422)) rejectedSetIds.add(setId);
  return false;
};

const visibleSets = <Row extends SetLog>(sets: Row[]): Row[] =>
  sets.filter((setLog) => !setLog.deletedAt);

export interface PendingAction {
  type: "openKeypad";
  planExerciseId: string;
  setIndex: number;
}

interface ActiveSessionState {
  session: SessionWithSets | null;
  pendingFinishes: PendingFinish[];
  planDay: PlanDay | null;
  currentExerciseIndex: number;
  pendingAction: PendingAction | null;
  exerciseChoices: Record<string, string>;

  chooseExercise: (planExerciseId: string, exerciseId: string) => void;
  startSession: (planDay: PlanDay, athleteId: string, assignedPlanId?: string) => void;
  setPendingAction: (action: PendingAction) => void;
  clearPendingAction: () => void;
  logSet: (input: DraftSetInput) => SetLog;
  editSet: (id: string, patch: EditSetPatch) => void;
  deleteSet: (id: string) => void;
  removeLastSet: (planExerciseId: string) => void;
  setExerciseIndex: (index: number) => void;
  nextExercise: () => void;
  prevExercise: () => void;
  endSession: () => SessionWithSets | null;
  cancelSession: () => void;
  adoptResumableSession: (detail: ApiSessionDetail, planDay: PlanDay) => void;
  syncPendingWork: () => Promise<boolean>;

  setsForExercise: (planExerciseId: string) => SetLog[];
}

/**
 * Sessão criada localmente antes da api confirmar: id temporário até
 * startSessionRequest resolver e o app adotar o id real do servidor.
 * Fica fora do estado do zustand para não ser serializado no AsyncStorage.
 */
let pendingSessionCreate: Promise<string> | null = null;

export const useActiveSessionStore = create<ActiveSessionState>()(
  persist(
    (set, get) => {
      function markSetSynced(sentSet: SetLog): LocalSet | undefined {
        const syncedAt = new Date().toISOString();
        let editedSince: LocalSet | undefined;
        const markOne = (setLog: LocalSet): LocalSet => {
          if (setLog.id !== sentSet.id) return setLog;
          if (setLog.editedAt === sentSet.editedAt && !setLog.deletedAt)
            return { ...setLog, syncedAt, createdOnServer: true };
          editedSince = { ...setLog, createdOnServer: true };
          return editedSince;
        };
        const markIn = <Owner extends SessionWithSets>(owner: Owner): Owner => ({
          ...owner,
          sets: owner.sets.map(markOne),
        });
        set((state) => ({
          session: state.session && markIn(state.session),
          pendingFinishes: state.pendingFinishes.map(markIn),
        }));
        return editedSince;
      }

      const settleSet = (sentSet: SetLog, knownSessionId?: string): Promise<boolean> => {
        const editedSince = markSetSynced(sentSet);
        return editedSince ? syncSet(editedSince, knownSessionId) : Promise.resolve(true);
      };

      const removeSet = (removedId: string) => {
        const withoutRemoved = <Owner extends SessionWithSets>(owner: Owner): Owner => ({
          ...owner,
          sets: owner.sets.filter((setLog) => setLog.id !== removedId),
        });
        set((state) => ({
          session: state.session && withoutRemoved(state.session),
          pendingFinishes: state.pendingFinishes.map(withoutRemoved),
        }));
      };

      const isKept = (setId: string): boolean =>
        [get().session, ...get().pendingFinishes].some((owner) =>
          owner?.sets.some((setLog) => setLog.id === setId),
        );

      async function syncDeleteSet(setLog: LocalSet): Promise<boolean> {
        if (postsInFlight.has(setLog.id)) return false;
        try {
          await deleteSetRequest(setLog.id);
        } catch (error) {
          if (!isApiStatus(error, 404)) return false;
        }
        removeSet(setLog.id);
        return true;
      }

      const updatePendingFinish = (finishedId: string, patch: Partial<PendingFinish>) =>
        set((state) => ({
          pendingFinishes: state.pendingFinishes.map((pending) =>
            pending.id === finishedId ? { ...pending, ...patch } : pending,
          ),
        }));

      async function resolveSessionId(fallback: string): Promise<string> {
        return pendingSessionCreate ? pendingSessionCreate : fallback;
      }

      const patchSet = (setLog: SetLog) =>
        updateSetRequest(setLog.id, {
          weight: setLog.weight,
          reps: setLog.reps,
          rir: setLog.rir,
          restTakenSeconds: setLog.restTakenSeconds,
          completedAt: setLog.completedAt,
          notes: setLog.notes,
        });

      async function syncNewSet(newSet: LocalSet, knownSessionId?: string): Promise<boolean> {
        try {
          const sessionId = knownSessionId ?? (await resolveSessionId(newSet.sessionId));
          if (!isKept(newSet.id)) return true;
          postsInFlight.add(newSet.id);
          await logSetRequest(sessionId, newSet)
            .catch(async (error: unknown) => {
              if (!isApiStatus(error, 409)) throw error;
              if (newSet.editedAt) await patchSet(newSet);
            })
            .finally(() => postsInFlight.delete(newSet.id));
        } catch (error) {
          return rejectIfInvalid(newSet.id, error);
        }
        return settleSet(newSet, knownSessionId);
      }

      async function syncEditSet(setLog: LocalSet, knownSessionId?: string): Promise<boolean> {
        try {
          await patchSet(setLog);
        } catch (error) {
          return isApiStatus(error, 404)
            ? syncNewSet(setLog, knownSessionId)
            : rejectIfInvalid(setLog.id, error);
        }
        return settleSet(setLog, knownSessionId);
      }

      const syncSet = (setLog: LocalSet, knownSessionId?: string): Promise<boolean> =>
        setLog.deletedAt
          ? syncDeleteSet(setLog)
          : setLog.editedAt && setLog.createdOnServer !== false
            ? syncEditSet(setLog, knownSessionId)
            : syncNewSet(setLog, knownSessionId);

      const isSynced = (setLog: SetLog): boolean => setLog.syncedAt !== null;

      async function syncInOrder(sets: LocalSet[], knownSessionId?: string): Promise<boolean> {
        for (const setLog of sets.filter((pending) => !isSynced(pending))) {
          rejectedSetIds.delete(setLog.id);
          const synced = await syncSet(setLog, knownSessionId);
          if (!synced && !rejectedSetIds.has(setLog.id)) return false;
        }
        return true;
      }

      const dropPendingFinish = (finishedId: string) =>
        set((state) => ({
          pendingFinishes: state.pendingFinishes.filter((pending) => pending.id !== finishedId),
        }));

      const findPendingFinish = (finishedId: string) =>
        get().pendingFinishes.find((pending) => pending.id === finishedId);

      async function syncEndSession(
        finished: PendingFinish,
        knownSessionId?: string,
      ): Promise<boolean> {
        try {
          const sessionId = knownSessionId ?? (await resolveSessionId(finished.id));
          await finishSessionRequest(sessionId, {
            endedAt: finished.endedAt ?? new Date().toISOString(),
            bodyweightKg: finished.bodyweightKg,
            perceivedFatigue: finished.perceivedFatigue,
            notes: finished.notes,
          });
          void queryClient.invalidateQueries({ queryKey: ["sessions"] });
          if (findPendingFinish(finished.id)?.sets.every(isSynced)) dropPendingFinish(finished.id);
          return true;
        } catch {
          return false;
        }
      }

      async function ensureServerSession(finishedId: string): Promise<string | null> {
        const knownId = findPendingFinish(finishedId)?.serverSessionId;
        if (knownId) return knownId;
        await pendingSessionCreate;
        const pending = findPendingFinish(finishedId);
        if (!pending) return null;
        if (pending.serverSessionId) return pending.serverSessionId;
        try {
          const apiSession = await startSessionRequest({
            assignedPlanId: pending.assignedPlanId,
            planDayId: pending.planDayId,
            startedAt: pending.startedAt,
          });
          updatePendingFinish(finishedId, { serverSessionId: apiSession.id });
          return apiSession.id;
        } catch {
          return null;
        }
      }

      async function syncFinishedSession(finished: PendingFinish): Promise<boolean> {
        const serverSessionId = await ensureServerSession(finished.id);
        if (!serverSessionId) return false;
        return (
          (await syncInOrder(finished.sets, serverSessionId)) &&
          (await syncEndSession(finished, serverSessionId))
        );
      }

      async function runPendingSync(): Promise<boolean> {
        for (const finished of get().pendingFinishes) await syncFinishedSession(finished);
        const active = get().session;
        if (active) await syncInOrder(active.sets);
        const current = get().session;
        const activeSynced =
          !current || (current.syncedAt !== null && current.sets.every(isSynced));
        return activeSynced && get().pendingFinishes.length === 0;
      }

      return {
        session: null,
        pendingFinishes: [],
        planDay: null,
        currentExerciseIndex: 0,
        pendingAction: null,
        exerciseChoices: {},

        setPendingAction: (action) => set({ pendingAction: action }),
        clearPendingAction: () => set({ pendingAction: null }),
        chooseExercise: (planExerciseId, exerciseId) =>
          set({ exerciseChoices: { ...get().exerciseChoices, [planExerciseId]: exerciseId } }),

        startSession: (planDay, athleteId, assignedPlanId) => {
          const localId = randomUuidV4();
          const startedAt = new Date().toISOString();
          const resolvedAssignedPlanId = assignedPlanId ?? null;
          const session: SessionWithSets = {
            id: localId,
            athleteId,
            assignedPlanId: resolvedAssignedPlanId,
            planDayId: planDay.id,
            startedAt,
            endedAt: null,
            bodyweightKg: null,
            notes: null,
            perceivedFatigue: null,
            syncedAt: null,
            sets: [],
          };
          set({ session, planDay, currentExerciseIndex: 0, exerciseChoices: {} });

          pendingSessionCreate = startSessionRequest({
            assignedPlanId: resolvedAssignedPlanId,
            planDayId: planDay.id,
            startedAt,
          })
            .then((apiSession) => {
              const current = get().session;
              if (current?.id === localId) {
                set({
                  session: {
                    ...mapApiSessionToLocal(apiSession),
                    sets: current.sets.map((s) => ({ ...s, sessionId: apiSession.id })),
                  },
                });
              }
              updatePendingFinish(localId, { serverSessionId: apiSession.id });
              return apiSession.id;
            })
            .catch(() => localId);
        },

        logSet: (input) => {
          const { session } = get();
          if (!session) throw new Error("no active session");
          const newSet: LocalSet = {
            id: randomUuidV4(),
            sessionId: session.id,
            exerciseId: get().exerciseChoices[input.planExerciseId] ?? input.exerciseId,
            planExerciseId: input.planExerciseId,
            assignedPlanId: session.assignedPlanId,
            setIndex: input.setIndex,
            type: "working",
            weight: input.weight,
            reps: input.reps,
            rir: input.rir,
            restTakenSeconds: input.restTakenSeconds,
            completedAt: new Date().toISOString(),
            notes: input.notes ?? null,
            editedAt: null,
            originalWeight: null,
            deletedAt: null,
            syncedAt: null,
            createdOnServer: false,
          };
          set({
            session: { ...session, sets: [...session.sets, newSet] },
          });

          recordLoadHistory(newSet, session.athleteId);

          void syncNewSet(newSet).then((synced) => {
            if (synced) void get().syncPendingWork();
          });

          return newSet;
        },

        editSet: (id, patch) => {
          const { session } = get();
          if (!session) return;
          const idx = session.sets.findIndex((s) => s.id === id);
          if (idx === -1) return;
          const original = session.sets[idx]!;
          const updated: LocalSet = {
            ...original,
            ...patch,
            editedAt: new Date().toISOString(),
            originalWeight: original.originalWeight ?? original.weight,
            syncedAt: null,
          };
          const sets = [...session.sets];
          sets[idx] = updated;
          set({ session: { ...session, sets } });
          recordLoadHistory(updated, session.athleteId);
          void syncSet(updated);
        },

        deleteSet: (id) => {
          const { session } = get();
          const deleted = session && visibleSets(session.sets).find((setLog) => setLog.id === id);
          if (!session || !deleted) return;
          void useLoadHistoryStore
            .getState()
            .invalidate(id, session.athleteId, deleted.exerciseId, "manual_override")
            .catch(() => {});
          if (deleted.createdOnServer === false && !postsInFlight.has(id)) {
            removeSet(id);
            return;
          }
          const tombstone: LocalSet = {
            ...deleted,
            deletedAt: new Date().toISOString(),
            syncedAt: null,
          };
          set({
            session: {
              ...session,
              sets: session.sets.map((setLog) => (setLog.id === id ? tombstone : setLog)),
            },
          });
          void syncSet(tombstone);
        },

        removeLastSet: (planExerciseId) => {
          const lastSet = get().setsForExercise(planExerciseId).at(-1);
          if (lastSet) get().deleteSet(lastSet.id);
        },

        setExerciseIndex: (index) => set({ currentExerciseIndex: index }),

        nextExercise: () => {
          const { planDay, currentExerciseIndex } = get();
          if (!planDay) return;
          const max = planDay.exercises.length - 1;
          set({ currentExerciseIndex: Math.min(currentExerciseIndex + 1, max) });
        },

        prevExercise: () => {
          const { currentExerciseIndex } = get();
          set({ currentExerciseIndex: Math.max(currentExerciseIndex - 1, 0) });
        },

        endSession: () => {
          const { session } = get();
          if (!session) return null;
          const finished: PendingFinish = {
            ...session,
            endedAt: new Date().toISOString(),
            serverSessionId: session.syncedAt === null ? null : session.id,
          };
          set((state) => ({
            session: null,
            planDay: null,
            currentExerciseIndex: 0,
            pendingFinishes: [...state.pendingFinishes, finished],
          }));
          void syncEndSession(finished);
          return finished;
        },

        cancelSession: () => {
          set({ session: null, planDay: null, currentExerciseIndex: 0, exerciseChoices: {} });
        },

        adoptResumableSession: (detail, planDay) => {
          if (get().session) return;
          pendingSessionCreate = Promise.resolve(detail.id);
          set({
            session: {
              ...mapApiSessionToLocal(detail),
              sets: detail.sets.map((apiSet) => ({
                ...mapApiSetToLocal(apiSet),
                createdOnServer: true,
              })),
            },
            planDay,
            currentExerciseIndex: 0,
            exerciseChoices: {},
          });
        },

        syncPendingWork: () => {
          inFlightSync ??= runPendingSync().finally(() => {
            inFlightSync = null;
          });
          return inFlightSync;
        },

        setsForExercise: (planExerciseId) => {
          const { session } = get();
          if (!session) return [];
          return visibleSets(session.sets).filter((s) => s.planExerciseId === planExerciseId);
        },
      };
    },
    {
      name: STORAGE_KEYS.activeSession,
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({
        ...state,
        session: state.session && { ...state.session, bodyweightKg: null },
        pendingFinishes: state.pendingFinishes.map((finished) => ({
          ...finished,
          bodyweightKg: null,
        })),
      }),
      onRehydrateStorage: () => () => useActiveSessionStore.setState({}),
      // Valida o estado persistido no limite do storage com os schemas v2.
      // Se a sessão ou o plano persistidos estiverem corrompidos/fora do schema,
      // descarta a sessão ativa de forma consistente (sem quebrar o app).
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<ActiveSessionState>;
        const sessionResult = p.session ? LocalSessionSchema.safeParse(p.session) : null;
        const planDayResult = p.planDay ? PlanDaySchema.safeParse(p.planDay) : null;
        const pendingResult = z.array(PendingFinishSchema).safeParse(p.pendingFinishes);
        const pendingFinishes = pendingResult.success ? pendingResult.data : [];
        const valid = sessionResult?.success && planDayResult?.success;
        if (!valid) {
          return {
            ...current,
            pendingFinishes,
            session: null,
            planDay: null,
            currentExerciseIndex: 0,
            pendingAction: null,
            exerciseChoices: {},
          };
        }
        return {
          ...current,
          pendingFinishes,
          session: sessionResult.data,
          planDay: planDayResult.data,
          currentExerciseIndex:
            typeof p.currentExerciseIndex === "number" ? p.currentExerciseIndex : 0,
          pendingAction: null,
          exerciseChoices: z.record(z.string()).catch({}).parse(p.exerciseChoices),
        };
      },
    },
  ),
);

onUserDataPurge(() =>
  useActiveSessionStore.setState({
    session: null,
    pendingFinishes: [],
    planDay: null,
    currentExerciseIndex: 0,
    pendingAction: null,
    exerciseChoices: {},
  }),
);
onSignOutSync(() => useActiveSessionStore.getState().syncPendingWork());

/**
 * Roda no boot (ou quando os planos do aluno carregam): se o servidor tem
 * uma sessão aberta e não há nenhuma sessão ativa localmente, retoma-a.
 * Sem sessão resumível ou sem o plano correspondente, é um no-op silencioso —
 * o aluno segue o fluxo normal de "iniciar treino".
 */
export async function reconcileActiveSession(assignments: AssignedPlan[]): Promise<void> {
  if (useActiveSessionStore.getState().session) return;

  try {
    const detail = await fetchResumableSession();
    if (!detail) return;
    const planDay = assignments.flatMap((a) => a.days).find((d) => d.id === detail.planDayId);
    if (!planDay) return;
    useActiveSessionStore.getState().adoptResumableSession(detail, planDay);
  } catch {
    // Sem sessão resumível agora; o aluno segue o fluxo normal de início.
  }
}
