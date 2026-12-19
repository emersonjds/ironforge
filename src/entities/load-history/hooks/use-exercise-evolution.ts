import { useQuery } from "@tanstack/react-query";
import { fetchLoadHistory } from "../api";
import { buildExerciseEvolution } from "../lib/exercise-evolution";

export function useExerciseEvolution(exerciseId: string) {
  return useQuery({
    queryKey: ["load-history", "exercise", exerciseId],
    queryFn: () => fetchLoadHistory(exerciseId),
    select: buildExerciseEvolution,
  });
}
