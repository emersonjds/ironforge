import { useQuery } from "@tanstack/react-query";
import { fetchSessions } from "../api";
import { weeksRangeEndingNow } from "../lib/weeks-range";

const CONSISTENCY_WEEKS = 26;

export function useConsistencySessions() {
  return useQuery({
    queryKey: ["sessions", "consistency"],
    queryFn: async () => {
      const page = await fetchSessions({ ...weeksRangeEndingNow(CONSISTENCY_WEEKS), limit: 200 });
      return page.items;
    },
  });
}
