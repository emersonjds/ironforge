import { useMemo } from "react";
import { useAssignments } from "@entities/plan";
import type { SetLog } from "@entities/session";
import type { StoredSession } from "@features/workout/hooks/use-last-finished-session";

export interface SessionExerciseRow {
  id: string;
  exerciseId: string;
  sets: SetLog[];
}

const rowsFromSets = (sets: readonly SetLog[]): SessionExerciseRow[] =>
  sets.reduce<SessionExerciseRow[]>((rows, set) => {
    const rowSet = { ...set, planExerciseId: set.exerciseId };
    const row = rows.find((existing) => existing.exerciseId === set.exerciseId);
    if (row) row.sets.push(rowSet);
    else rows.push({ id: set.exerciseId, exerciseId: set.exerciseId, sets: [rowSet] });
    return rows;
  }, []);

export function useSessionExercises(session: StoredSession | null) {
  const { data: assignments } = useAssignments();
  const planDay = session?.planDayId
    ? assignments?.flatMap((plan) => plan.days).find((day) => day.id === session.planDayId)
    : undefined;

  const rows = useMemo<SessionExerciseRow[]>(() => {
    if (!session) return [];
    if (!planDay) return rowsFromSets(session.sets);
    return planDay.exercises.map((planExercise) => ({
      id: planExercise.id,
      exerciseId: planExercise.exerciseId,
      sets: session.sets.filter((set) => set.planExerciseId === planExercise.id),
    }));
  }, [session, planDay]);

  return { planDay, rows };
}
