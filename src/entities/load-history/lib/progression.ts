import type { Equipment, MovementPattern, SetType } from "@/types/enums";

export type ProgressionReason =
  | "first_time"
  | "deload_week"
  | "decrease"
  | "increase_weight"
  | "range_closed"
  | "hold_hard"
  | "increase_reps";

export interface ProgressionSuggestion {
  weight: number;
  reps: number;
  reason: ProgressionReason;
}

export interface PreviousSet {
  weight: number;
  reps: number;
  rir: number | null;
  setType: SetType;
}

export const PROGRESSION_HINTS: Record<ProgressionReason, string> = {
  first_time: "Primeira vez: ache sua carga",
  deload_week: "Semana leve: mantenha a carga",
  decrease: "-{step} kg: reps abaixo da faixa",
  increase_weight: "+{step} kg: você fechou a faixa",
  range_closed: "Faixa fechada: fale com seu treinador",
  hold_hard: "Mantenha: ainda está pesado",
  increase_reps: "Mesma carga, tente +1 rep",
};

export const progressionHint = (reason: ProgressionReason, step: number): string =>
  PROGRESSION_HINTS[reason].replace("{step}", String(step).replace(".", ","));

const LOWER_BODY: MovementPattern[] = ["squat", "hinge", "lunge"];
const PLATE_LOADED: Equipment[] = ["barbell", "smith", "machine"];
const STEP_KG: Partial<Record<Equipment, number>> = { dumbbell: 2, kettlebell: 4 };
const NO_EXTERNAL_LOAD: Equipment[] = ["bodyweight", "band"];

export const loadStep = (equipment: Equipment, pattern: MovementPattern): number =>
  PLATE_LOADED.includes(equipment) && LOWER_BODY.includes(pattern)
    ? 5
    : (STEP_KG[equipment] ?? 2.5);

export const suggestNextSet = ({
  lastSets,
  repRangeMin,
  repRangeMax,
  targetRir,
  equipment,
  pattern,
  volumeMultiplier = 1,
}: {
  lastSets: readonly PreviousSet[];
  repRangeMin: number;
  repRangeMax: number;
  targetRir: number;
  equipment: Equipment;
  pattern: MovementPattern;
  volumeMultiplier?: number;
}): ProgressionSuggestion => {
  const workingSets = lastSets.filter((set) => set.setType === "working");
  if (!workingSets.length) return { weight: 0, reps: repRangeMin, reason: "first_time" };

  const topWeight = Math.max(...workingSets.map((set) => set.weight));
  const noExternalLoad = NO_EXTERNAL_LOAD.includes(equipment);
  if (topWeight <= 0 && !noExternalLoad)
    return { weight: 0, reps: repRangeMin, reason: "first_time" };
  const topSets = workingSets.filter((set) => set.weight === topWeight);
  const lowestReps = Math.min(...topSets.map((set) => set.reps));
  const step = loadStep(equipment, pattern);
  const tooHard = topSets.some((set) => set.rir !== null && set.rir < targetRir);

  if (volumeMultiplier < 1) return { weight: topWeight, reps: lowestReps, reason: "deload_week" };
  if (
    !noExternalLoad &&
    topSets.filter((set) => set.reps < repRangeMin).length * 2 > topSets.length
  ) {
    return { weight: Math.max(0, topWeight - step), reps: repRangeMin, reason: "decrease" };
  }
  if (lowestReps >= repRangeMax && !tooHard) {
    return noExternalLoad
      ? { weight: topWeight, reps: lowestReps, reason: "range_closed" }
      : { weight: topWeight + step, reps: repRangeMin, reason: "increase_weight" };
  }
  if (tooHard) return { weight: topWeight, reps: lowestReps, reason: "hold_hard" };
  return {
    weight: topWeight,
    reps: Math.min(lowestReps + 1, repRangeMax),
    reason: "increase_reps",
  };
};
