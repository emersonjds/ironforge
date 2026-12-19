import { buildExerciseEvolution } from "@entities/load-history/lib/exercise-evolution";

const entry = (sessionId: string, performedAt: string, weight: number, reps: number) => ({
  sessionId,
  performedAt,
  weight,
  reps,
});

describe("buildExerciseEvolution", () => {
  it("keeps the best set of each session, oldest session first, with its estimated 1RM", () => {
    const points = buildExerciseEvolution([
      entry("s-2", "2026-12-08T12:05:00.000Z", 80, 8),
      entry("s-1", "2026-12-01T12:00:00.000Z", 70, 10),
      entry("s-2", "2026-12-08T12:00:00.000Z", 80, 6),
      entry("s-1", "2026-12-01T12:03:00.000Z", 75, 5),
      entry("s-2", "2026-12-08T12:10:00.000Z", 77.5, 10),
    ]);

    expect(points).toEqual([
      {
        sessionId: "s-1",
        performedAt: "2026-12-01T12:03:00.000Z",
        weight: 75,
        reps: 5,
        e1rm: 87.5,
      },
      {
        sessionId: "s-2",
        performedAt: "2026-12-08T12:05:00.000Z",
        weight: 80,
        reps: 8,
        e1rm: 101.3,
      },
    ]);
  });

  it("returns no points without history", () => {
    expect(buildExerciseEvolution([])).toEqual([]);
  });
});
