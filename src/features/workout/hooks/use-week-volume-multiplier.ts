import { currentWeekConfig, useAssignments } from "@entities/plan";

export function useWeekVolumeMultiplier(planDayId: string | undefined): number {
  const { data: assignments } = useAssignments();
  const assignment = planDayId
    ? assignments?.find((plan) => plan.days.some((day) => day.id === planDayId))
    : undefined;
  if (!assignment) return 1;
  return currentWeekConfig(assignment, new Date())?.volumeMultiplier ?? 1;
}
