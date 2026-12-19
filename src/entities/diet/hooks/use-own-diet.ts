import { useQuery } from "@tanstack/react-query";
import { fetchOwnDiet } from "../api";

export function useOwnDiet() {
  return useQuery({
    queryKey: ["athlete", "diet"],
    queryFn: fetchOwnDiet,
  });
}
