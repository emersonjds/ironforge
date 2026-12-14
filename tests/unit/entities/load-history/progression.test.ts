import {
  loadStep,
  type PreviousSet,
  progressionHint,
  suggestNextSet,
} from "@entities/load-history/lib/progression";
import type { Equipment, MovementPattern } from "@/types/enums";

const working = (weight: number, reps: number, rir: number | null = null): PreviousSet => ({
  weight,
  reps,
  rir,
  setType: "working",
});

const series = (
  weight: number,
  reps: number[],
  rirs: (number | null)[] = [null, null, null],
): PreviousSet[] => reps.map((repCount, index) => working(weight, repCount, rirs[index] ?? null));

interface Row {
  name: string;
  lastSets: PreviousSet[];
  equipment?: Equipment;
  pattern?: MovementPattern;
  volumeMultiplier?: number;
  expected: { reason: string; weight: number; reps: number };
}

const rows: Row[] = [
  { name: "1 no history", lastSets: [], expected: { reason: "first_time", weight: 0, reps: 8 } },
  {
    name: "2 top of range at target rir",
    lastSets: series(100, [12, 12, 12], [2, 2, 3]),
    expected: { reason: "increase_weight", weight: 102.5, reps: 8 },
  },
  {
    name: "3 top of range with rir not logged",
    lastSets: series(100, [12, 12, 12]),
    expected: { reason: "increase_weight", weight: 102.5, reps: 8 },
  },
  {
    name: "4 top of range with one set harder than target",
    lastSets: series(100, [12, 12, 12], [2, 1, 2]),
    expected: { reason: "hold_hard", weight: 100, reps: 12 },
  },
  {
    name: "5 one set below the top",
    lastSets: series(100, [12, 12, 11]),
    expected: { reason: "increase_reps", weight: 100, reps: 12 },
  },
  {
    name: "6 last set at rir 0",
    lastSets: series(100, [10, 9, 9], [2, 2, 0]),
    expected: { reason: "hold_hard", weight: 100, reps: 9 },
  },
  {
    name: "7 most sets below the range",
    lastSets: series(100, [7, 7, 8]),
    expected: { reason: "decrease", weight: 97.5, reps: 8 },
  },
  {
    name: "8 warmup ignored",
    lastSets: [
      { weight: 60, reps: 12, rir: null, setType: "warmup" },
      ...series(100, [12, 12, 12]),
    ],
    expected: { reason: "increase_weight", weight: 102.5, reps: 8 },
  },
  {
    name: "9 dropset ignored",
    lastSets: [
      ...series(100, [10, 10, 10]),
      { weight: 70, reps: 15, rir: null, setType: "dropset" },
    ],
    expected: { reason: "increase_reps", weight: 100, reps: 11 },
  },
  {
    name: "10 dumbbell steps 2 kg",
    lastSets: series(20, [12, 12, 12]),
    equipment: "dumbbell",
    expected: { reason: "increase_weight", weight: 22, reps: 8 },
  },
  {
    name: "11 barbell squat steps 5 kg",
    lastSets: series(140, [12, 12, 12]),
    pattern: "squat",
    expected: { reason: "increase_weight", weight: 145, reps: 8 },
  },
  {
    name: "12 deload week holds",
    lastSets: series(100, [12, 12, 12]),
    volumeMultiplier: 0.6,
    expected: { reason: "deload_week", weight: 100, reps: 12 },
  },
];

describe("suggestNextSet", () => {
  it.each(rows)(
    "$name",
    ({ lastSets, equipment = "barbell", pattern = "push_h", volumeMultiplier, expected }) => {
      const result = suggestNextSet({
        lastSets,
        repRangeMin: 8,
        repRangeMax: 12,
        targetRir: 2,
        equipment,
        pattern,
        volumeMultiplier,
      });

      expect(result).toEqual(expected);
    },
  );

  it("keeps the load and closes the range for bodyweight at the top", () => {
    const result = suggestNextSet({
      lastSets: series(0, [12, 12, 12]),
      repRangeMin: 8,
      repRangeMax: 12,
      targetRir: 2,
      equipment: "bodyweight",
      pattern: "push_h",
    });

    expect(result).toEqual({ reason: "range_closed", weight: 0, reps: 12 });
  });

  it.each(["bodyweight", "band"] as const)(
    "never drops load for %s below the range",
    (equipment) => {
      const result = suggestNextSet({
        lastSets: series(0, [6, 6, 7]),
        repRangeMin: 8,
        repRangeMax: 12,
        targetRir: 2,
        equipment,
        pattern: "push_h",
      });

      expect(result).toEqual({ reason: "increase_reps", weight: 0, reps: 7 });
    },
  );

  it("treats a zero load on loaded equipment as a first time", () => {
    const result = suggestNextSet({
      lastSets: series(0, [10, 10, 10]),
      repRangeMin: 8,
      repRangeMax: 12,
      targetRir: 2,
      equipment: "barbell",
      pattern: "push_h",
    });

    expect(result).toEqual({ reason: "first_time", weight: 0, reps: 8 });
  });
});

describe("loadStep", () => {
  it.each([
    ["barbell", "push_h", 2.5],
    ["cable", "pull_v", 2.5],
    ["kettlebell", "hinge", 4],
    ["band", "push_h", 2.5],
    ["machine", "lunge", 5],
    ["smith", "hinge", 5],
    ["dumbbell", "squat", 2],
  ] as const)("%s %s steps %d kg", (equipment, pattern, step) => {
    expect(loadStep(equipment, pattern)).toBe(step);
  });
});

describe("progressionHint", () => {
  it("writes the load step in pt-BR", () => {
    expect(progressionHint("increase_weight", 2.5)).toBe("+2,5 kg: você fechou a faixa");
    expect(progressionHint("decrease", 5)).toBe("-5 kg: reps abaixo da faixa");
    expect(progressionHint("increase_reps", 2.5)).toBe("Mesma carga, tente +1 rep");
  });
});
