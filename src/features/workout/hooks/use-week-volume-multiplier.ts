import { useAssignments } from "@entities/plan";

const MS_PER_WEEK = 7 * 24 * 60 * 60 * 1000;

export function useWeekVolumeMultiplier(planDayId: string | undefined): number {
  const { data: assignments } = useAssignments();
  const assignment = planDayId
    ? assignments?.find((plan) => plan.days.some((day) => day.id === planDayId))
    : undefined;
  if (!assignment) return 1;
  const [year = 0, month = 1, day = 1] = assignment.startDate.slice(0, 10).split("-").map(Number);
  const localStart = new Date(year, month - 1, day).getTime();
  const weekNumber = Math.floor((Date.now() - localStart) / MS_PER_WEEK) + 1;
  return (
    assignment.weekConfigs.find((config) => config.weekNumber === weekNumber)?.volumeMultiplier ?? 1
  );
}
