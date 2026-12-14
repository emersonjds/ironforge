import { useQuery } from "@tanstack/react-query";
import { fetchExerciseDemos } from "../api";
import { sortDemos } from "../lib/sort-demos";

export function useExerciseDemos(exerciseId: string | null) {
  return useQuery({
    queryKey: ["exercise-demos", exerciseId],
    queryFn: () => fetchExerciseDemos(exerciseId as string),
    enabled: exerciseId !== null,
    select: sortDemos,
  });
}
