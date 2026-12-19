import { useQuery } from "@tanstack/react-query";
import { fetchOwnAthleteProfile } from "../api";

export function useOwnAthleteProfile() {
  return useQuery({
    queryKey: ["athlete", "me"],
    queryFn: fetchOwnAthleteProfile,
  });
}
