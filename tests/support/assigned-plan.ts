import type { Exercise } from "@entities/exercise";
import { EXERCISE_CATALOG } from "@entities/exercise/catalog";
import type { AssignedPlan, PlanExercise } from "@entities/plan";

export const BENCH_ID = "a1b2c3d4-0000-4000-8000-00000000be01";
export const INCLINE_ID = "a1b2c3d4-0000-4000-8000-00000000c102";
export const UNKNOWN_ID = "a1b2c3d4-0000-4000-8000-00000000f003";
export const DAY_ID = "a1b2c3d4-0000-4000-8000-0000000000d1";

const planExercise = (overrides: Partial<PlanExercise>): PlanExercise => ({
  id: "a1b2c3d4-0000-4000-8000-0000000000e1",
  exerciseId: BENCH_ID,
  order: 0,
  targetSets: 3,
  repRangeMin: 6,
  repRangeMax: 10,
  restSeconds: 120,
  targetRir: 2,
  isSupersetWith: null,
  coachNote: null,
  ...overrides,
});

export const ASSIGNED_PLAN: AssignedPlan = {
  id: "a1b2c3d4-0000-4000-8000-0000000000a1",
  athleteId: "a1b2c3d4-0000-4000-8000-0000000000b1",
  coachId: null,
  templateId: null,
  name: "Hipertrofia",
  weeks: 8,
  startDate: "2026-12-01",
  status: "active",
  days: [
    {
      id: DAY_ID,
      slotLabel: "A",
      slotIndex: 0,
      name: "Peito e tríceps",
      targetDaysOfWeek: [],
      exercises: [
        planExercise({}),
        planExercise({
          id: "a1b2c3d4-0000-4000-8000-0000000000e2",
          exerciseId: INCLINE_ID,
          order: 1,
        }),
        planExercise({
          id: "a1b2c3d4-0000-4000-8000-0000000000e3",
          exerciseId: UNKNOWN_ID,
          order: 2,
        }),
      ],
    },
  ],
  weekConfigs: [],
  weekVisibility: "all",
  coachNotes: null,
  version: 1,
  deletedAt: null,
  createdAt: "2026-12-01T00:00:00.000Z",
  syncedAt: null,
};

const exercise = (id: string, name: string): Exercise => {
  const base = EXERCISE_CATALOG[0];
  if (!base) throw new Error("empty catalog");
  return { ...base, id, name };
};

export const API_EXERCISES: Exercise[] = [
  exercise(BENCH_ID, "Supino reto com barra"),
  exercise(INCLINE_ID, "Supino inclinado com halteres"),
];

export const findApiExercise = (exerciseId: string | null) => ({
  exercise: API_EXERCISES.find((candidate) => candidate.id === exerciseId) ?? null,
  isLoading: false,
  isError: false,
});
