import { skipToken, useQuery } from "@tanstack/react-query";
import { fetchInvitePreview } from "../api";

export function useInvitePreview(token: string | undefined) {
  return useQuery({
    queryKey: ["invite", token],
    queryFn: token ? () => fetchInvitePreview(token) : skipToken,
    retry: false,
  });
}
