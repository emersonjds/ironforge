import { useQuery } from "@tanstack/react-query";
import { fetchExerciseDemos } from "../api";

export function useExerciseDemos(exerciseId: string | null) {
  return useQuery({
    queryKey: ["exercise-demos", exerciseId],
    queryFn: () => fetchExerciseDemos(exerciseId as string),
    enabled: exerciseId !== null,
  });
}
