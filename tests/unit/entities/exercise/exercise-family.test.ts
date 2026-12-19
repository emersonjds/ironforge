import type { Exercise } from "@entities/exercise";
import { alternativesFor, exerciseFamily } from "@entities/exercise";
import { getExercise } from "@entities/exercise/catalog";
import type { Equipment } from "@/types/enums";

const BENCH = getExercise("ex-bench-barbell");
if (!BENCH) throw new Error("bench missing from catalog");

const exercise = (
  id: string,
  name: string,
  equipment: Equipment,
  baseExerciseId: string | null,
): Exercise => ({ ...BENCH, id, name, equipment, baseExerciseId });

const BASE = exercise("bench", "Supino reto", "barbell", null);
const MACHINE = exercise("bench-machine", "Supino na máquina", "machine", "bench");
const CABLE = exercise("bench-cable", "Crucifixo no cabo", "cable", "bench");
const DUMBBELL = exercise("bench-dumbbell", "Supino com halteres", "dumbbell", "bench");
const SQUAT = exercise("squat", "Agachamento", "barbell", null);

describe("exerciseFamily", () => {
  it("groups the base with every variation of it, from the base or a variation", () => {
    const catalog = [SQUAT, DUMBBELL, BASE, MACHINE, CABLE];

    expect(exerciseFamily(catalog, "bench").map((member) => member.id)).toEqual([
      "bench-dumbbell",
      "bench",
      "bench-machine",
      "bench-cable",
    ]);
    expect(exerciseFamily(catalog, "bench-machine")).toHaveLength(4);
    expect(exerciseFamily(catalog, "missing")).toEqual([]);
  });
});

describe("alternativesFor", () => {
  const family = [BASE, MACHINE, CABLE, DUMBBELL];

  it("offers the free members, by name, for a machine exercise", () => {
    expect(alternativesFor(family, MACHINE).map((member) => member.name)).toEqual([
      "Supino com halteres",
      "Supino reto",
    ]);
  });

  it("offers the machine, cable and smith members, by name, for a free exercise", () => {
    expect(alternativesFor(family, DUMBBELL).map((member) => member.name)).toEqual([
      "Crucifixo no cabo",
      "Supino na máquina",
    ]);
  });

  it("offers nothing when the family has a single mode", () => {
    expect(alternativesFor([BASE, DUMBBELL], BASE)).toEqual([]);
  });
});
