import { useMemo } from "react";
import { alternativesFor, exerciseFamily } from "../lib/exercise-family";
import type { Exercise } from "../schema";
import { useExercises } from "./use-exercises";

export function useExerciseFamily(exerciseId: string) {
  const { data } = useExercises();
  const family = useMemo(() => exerciseFamily(data ?? [], exerciseId), [data, exerciseId]);
  return {
    family,
    alternativesFor: (prescribed: Exercise) => alternativesFor(family, prescribed),
  };
}
