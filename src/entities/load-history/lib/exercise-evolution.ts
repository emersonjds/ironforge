import { epley1RM } from "@entities/session/lib/e1rm";

interface LoggedSet {
  sessionId: string;
  performedAt: string;
  weight: number;
  reps: number;
}

export interface ExerciseEvolutionPoint extends LoggedSet {
  e1rm: number;
}

export function buildExerciseEvolution(entries: readonly LoggedSet[]): ExerciseEvolutionPoint[] {
  const bestBySession = new Map<string, LoggedSet>();
  for (const entry of entries) {
    const best = bestBySession.get(entry.sessionId);
    const isBetter =
      !best ||
      entry.weight > best.weight ||
      (entry.weight === best.weight && entry.reps > best.reps);
    if (isBetter) bestBySession.set(entry.sessionId, entry);
  }
  return [...bestBySession.values()]
    .sort((first, second) => first.performedAt.localeCompare(second.performedAt))
    .map(({ sessionId, performedAt, weight, reps }) => ({
      sessionId,
      performedAt,
      weight,
      reps,
      e1rm: Math.round(epley1RM(weight, reps) * 10) / 10,
    }));
}
