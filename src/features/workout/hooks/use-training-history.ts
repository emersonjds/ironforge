import {
  dateKey,
  type Session,
  type SessionWithSets,
  useConsistencySessions,
} from "@entities/session";
import { useMemo } from "react";
import { useLastFinishedSession } from "./use-last-finished-session";
import { useSessionHistory } from "./use-session-history";

export type TrainedSession = Session | SessionWithSets;

interface TrainingHistory {
  byDay: Map<string, TrainedSession>;
  lastSession: TrainedSession | null;
  isLoading: boolean;
  isError: boolean;
}

const startTime = (session: Session): number => Date.parse(session.startedAt);

/** Device sessions win over the API's for the same day: they carry the sets and exist offline. */
export function useTrainingHistory(): TrainingHistory {
  const storedByDay = useSessionHistory();
  const lastStored = useLastFinishedSession();
  const { data: syncedSessions, isLoading, isError } = useConsistencySessions();

  const history = useMemo(() => {
    const finishedSynced = (syncedSessions ?? []).filter((session) => session.endedAt !== null);
    const oldestFirst = [...finishedSynced].sort(
      (left, right) => startTime(left) - startTime(right),
    );
    const byDay = new Map<string, TrainedSession>(
      [...oldestFirst, ...Object.values(storedByDay)].map((session) => [
        dateKey(new Date(session.startedAt)),
        session,
      ]),
    );
    const lastSynced = oldestFirst.at(-1) ?? null;
    const isSyncedNewer =
      lastSynced !== null && (!lastStored || startTime(lastSynced) > startTime(lastStored));
    return { byDay, lastSession: isSyncedNewer ? lastSynced : lastStored };
  }, [storedByDay, lastStored, syncedSessions]);

  const hasNoSource = !lastStored && !syncedSessions;
  return { ...history, isLoading: hasNoSource && isLoading, isError: hasNoSource && isError };
}
