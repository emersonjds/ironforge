import { useQueries } from "@tanstack/react-query";
import { fetchLoadHistory } from "../api";
import { pickPreviousSession } from "../lib/previous-session";
import type { LoadHistoryEntry } from "../schema";

export function useRemoteLoadHistory(
  exerciseIds: string[],
  excludeSessionId: string,
): Record<string, LoadHistoryEntry[]> {
  const results = useQueries({
    queries: exerciseIds.map((exerciseId) => ({
      queryKey: ["load-history", "exercise", exerciseId],
      queryFn: () => fetchLoadHistory(exerciseId),
    })),
  });
  return Object.fromEntries(
    exerciseIds.map((exerciseId, index) => [
      exerciseId,
      pickPreviousSession(results[index]?.data ?? [], excludeSessionId).map((row) => ({
        ...row,
        invalidatedAt: null,
        invalidationReason: null,
      })),
    ]),
  );
}
