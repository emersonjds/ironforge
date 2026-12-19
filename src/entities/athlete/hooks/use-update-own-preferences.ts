import { useMutation, useQueryClient } from "@tanstack/react-query";
import { updateOwnPreferences } from "../api";
import type { OwnAthleteProfile, OwnPreferencesInput } from "../schema";

const PROFILE_KEY = ["athlete", "me"];

export function useUpdateOwnPreferences() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: updateOwnPreferences,
    onMutate: async (input: OwnPreferencesInput) => {
      await queryClient.cancelQueries({ queryKey: PROFILE_KEY });
      const previous = queryClient.getQueryData<OwnAthleteProfile>(PROFILE_KEY);
      if (previous) queryClient.setQueryData(PROFILE_KEY, { ...previous, ...input });
      return { previous };
    },
    onError: (_error, _input, context) => {
      if (context?.previous) queryClient.setQueryData(PROFILE_KEY, context.previous);
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: PROFILE_KEY });
      void queryClient.invalidateQueries({ queryKey: ["exercise-demos"] });
    },
  });
}
