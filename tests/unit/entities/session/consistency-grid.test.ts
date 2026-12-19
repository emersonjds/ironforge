import { buildConsistencyGrid } from "@entities/session/lib/consistency-grid";
import type { Session } from "@entities/session/schema";

const TODAY = new Date(2026, 11, 9, 12, 0, 0);

const daysAgo = (days: number): string => {
  const day = new Date(TODAY);
  day.setDate(TODAY.getDate() - days);
  return day.toISOString();
};

const session = (endedAt: string | null, index: number): Session => ({
  id: `session-${index}`,
  athleteId: "athlete-1",
  assignedPlanId: null,
  planDayId: null,
  startedAt: endedAt ?? daysAgo(0),
  endedAt,
  bodyweightKg: null,
  perceivedFatigue: null,
  notes: null,
  syncedAt: null,
});

const sessionsOn = (days: number, count: number): Session[] =>
  Array.from({ length: count }, (_, index) => session(daysAgo(days), days * 100 + index));

describe("buildConsistencyGrid", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(TODAY);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("draws 26 empty weeks of 7 days by default", () => {
    const grid = buildConsistencyGrid([]);

    expect(grid).toHaveLength(26);
    expect(grid.every((week) => week.length === 7 && week.every((level) => level === 0))).toBe(
      true,
    );
  });

  it("paints the local day of a late-evening session, not the next UTC day", () => {
    const lateEvening = new Date(2026, 11, 9, 23, 30, 0);
    jest.setSystemTime(lateEvening);
    const grid = buildConsistencyGrid([session(lateEvening.toISOString(), 1)]);

    expect(grid[25]?.[lateEvening.getDay()]).toBe(1);
  });

  it("ranks each trained day by quartile of the session volume", () => {
    const sessions = [
      ...sessionsOn(3, 1),
      ...sessionsOn(2, 4),
      ...sessionsOn(1, 6),
      ...sessionsOn(0, 8),
      ...sessionsOn(7, 2),
      ...sessionsOn(8, 3),
      ...sessionsOn(9, 5),
      ...sessionsOn(10, 7),
      session(null, 999),
    ];

    const grid = buildConsistencyGrid(sessions, 2);

    expect(grid).toEqual([
      [3, 2, 1, 1, 0, 0, 0],
      [1, 2, 3, 4, 0, 0, 0],
    ]);
  });
});
