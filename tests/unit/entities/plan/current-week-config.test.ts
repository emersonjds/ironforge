import type { WeekConfig } from "@entities/plan";
import { currentWeekConfig, currentWeekNumber } from "@entities/plan/lib/current-week-config";

const config = (overrides: Partial<WeekConfig> & { weekNumber: number }): WeekConfig => ({
  volumeMultiplier: 1,
  rir: null,
  intensityNote: null,
  ...overrides,
});

describe("currentWeekNumber", () => {
  it("counts week 1 before the plan starts", () => {
    expect(currentWeekNumber("2026-12-10", new Date(2026, 11, 1, 9))).toBe(1);
  });

  it("counts week 3 on the fifteenth day", () => {
    expect(currentWeekNumber("2026-12-01", new Date(2026, 11, 15, 9))).toBe(3);
  });

  it("uses the local calendar day late in the evening", () => {
    expect(currentWeekNumber("2026-12-01", new Date(2026, 11, 7, 23, 59))).toBe(1);
    expect(currentWeekNumber("2026-12-01", new Date(2026, 11, 8, 0, 1))).toBe(2);
  });
});

describe("currentWeekConfig", () => {
  const now = new Date(2026, 11, 15, 9);

  it("returns this week's config", () => {
    const week3 = config({ weekNumber: 3, volumeMultiplier: 0.9, rir: 2, intensityNote: "Deload" });
    const plan = { startDate: "2026-12-01", weekConfigs: [config({ weekNumber: 2 }), week3] };

    expect(currentWeekConfig(plan, now)).toEqual(week3);
  });

  it("returns null without a config for this week", () => {
    const plan = { startDate: "2026-12-01", weekConfigs: [config({ weekNumber: 2, rir: 1 })] };

    expect(currentWeekConfig(plan, now)).toBeNull();
  });

  it("returns null when this week's config only holds defaults", () => {
    const plan = {
      startDate: "2026-12-01",
      weekConfigs: [config({ weekNumber: 3, intensityNote: "" })],
    };

    expect(currentWeekConfig(plan, now)).toBeNull();
  });

  it("keeps a config with only a target RIR", () => {
    const plan = { startDate: "2026-12-01", weekConfigs: [config({ weekNumber: 3, rir: 0 })] };

    expect(currentWeekConfig(plan, now)?.rir).toBe(0);
  });

  it("keeps a config with only an intensity note", () => {
    const plan = {
      startDate: "2026-12-01",
      weekConfigs: [config({ weekNumber: 3, intensityNote: "Foco na técnica" })],
    };

    expect(currentWeekConfig(plan, now)?.intensityNote).toBe("Foco na técnica");
  });
});
