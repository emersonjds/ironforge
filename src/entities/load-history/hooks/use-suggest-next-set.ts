import { useEffect } from "react";
import type { PlanExercise } from "@entities/plan";
import type { Equipment, MovementPattern } from "@/types/enums";
import { loadStep, progressionHint, suggestNextSet } from "../lib/progression";
import type { ProgressionSuggestion } from "../lib/progression";
import { useLoadHistoryStore } from "../store";
import type { LoadHistoryEntry } from "../schema";

export interface SetSuggestionWithNote extends Omit<ProgressionSuggestion, "reason"> {
  reason: ProgressionSuggestion["reason"] | "stale_return";
  note: string;
}

const DAY_MS = 24 * 60 * 60 * 1000;

function roundToHalf(n: number): number {
  return Math.round(n * 2) / 2;
}

function daysSince(isoDate: string): number {
  return (Date.now() - new Date(isoDate).getTime()) / DAY_MS;
}

function stalenessMultiplier(days: number): number | null {
  if (days < 21) return null;
  if (days < 28) return 0.9;
  if (days < 42) return 0.85;
  return 0.8;
}

interface Options {
  athleteId: string;
  exerciseId: string;
  planExercise: PlanExercise;
  movementPattern: MovementPattern;
  equipment: Equipment;
  volumeMultiplier?: number;
  fallbackEntries?: LoadHistoryEntry[];
}

export function useSuggestNextSet({
  athleteId,
  exerciseId,
  planExercise,
  movementPattern,
  equipment,
  volumeMultiplier,
  fallbackEntries = [],
}: Options): SetSuggestionWithNote | null {
  const hydrateForExercise = useLoadHistoryStore((s) => s.hydrateForExercise);
  const getEntriesFor = useLoadHistoryStore((s) => s.getEntriesFor);
  const entries = useLoadHistoryStore((s) => s.entries[`${athleteId}:${exerciseId}`]);

  useEffect(() => {
    hydrateForExercise(athleteId, exerciseId);
  }, [athleteId, exerciseId, hydrateForExercise]);

  if (entries === undefined) return null; // hydrating

  const localWorking = getEntriesFor(athleteId, exerciseId).filter((e) => e.setType === "working");
  const validEntries = (localWorking.length ? localWorking : [...fallbackEntries])
    .sort((a, b) => b.performedAt.localeCompare(a.performedAt));
  const last = validEntries[0];

  if (last) {
    const ageDays = daysSince(last.performedAt);
    const mult = stalenessMultiplier(ageDays);
    if (mult !== null) {
      const label =
        ageDays < 28 ? "Retorno (leve redução)" :
        ageDays < 42 ? "Retorno (redução moderada)" :
        "Retorno após pausa longa";
      return {
        weight: roundToHalf(last.weight * mult),
        reps: planExercise.repRangeMin,
        reason: "stale_return",
        note: label,
      };
    }
  }

  const suggestion = suggestNextSet({
    lastSets: validEntries.filter((entry) => entry.sessionId === last?.sessionId).reverse(),
    repRangeMin: planExercise.repRangeMin,
    repRangeMax: planExercise.repRangeMax,
    targetRir: planExercise.targetRir,
    equipment,
    pattern: movementPattern,
    volumeMultiplier,
  });

  return { ...suggestion, note: progressionHint(suggestion.reason, loadStep(equipment, movementPattern)) };
}
