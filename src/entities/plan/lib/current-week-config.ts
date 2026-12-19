import type { AssignedPlan, WeekConfig } from "../schema";

const MS_PER_WEEK = 7 * 24 * 60 * 60 * 1000;

export function currentWeekNumber(startDate: string, now: Date): number {
  const [year = 0, month = 1, day = 1] = startDate.slice(0, 10).split("-").map(Number);
  const localStart = new Date(year, month - 1, day).getTime();
  return Math.max(1, Math.floor((now.getTime() - localStart) / MS_PER_WEEK) + 1);
}

export function currentWeekConfig(
  assignment: Pick<AssignedPlan, "startDate" | "weekConfigs">,
  now: Date,
): WeekConfig | null {
  const weekNumber = currentWeekNumber(assignment.startDate, now);
  const config = assignment.weekConfigs.find((week) => week.weekNumber === weekNumber);
  if (!config) return null;
  const isDefault = config.volumeMultiplier === 1 && config.rir === null && !config.intensityNote;
  return isDefault ? null : config;
}
