import { skipToken, useQuery } from "@tanstack/react-query";
import { fetchSessionDetail } from "../api";

export function useSessionDetail(sessionId: string | null) {
  return useQuery({
    queryKey: ["sessions", "detail", sessionId],
    queryFn: sessionId ? () => fetchSessionDetail(sessionId) : skipToken,
  });
}
