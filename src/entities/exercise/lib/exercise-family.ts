import type { Equipment } from "@/types/enums";
import type { Exercise } from "../schema";

const MACHINE_LIKE: Equipment[] = ["machine", "cable", "smith"];

export const isMachineLike = (equipment: Equipment): boolean => MACHINE_LIKE.includes(equipment);

const baseIdOf = (exercise: Exercise): string => exercise.baseExerciseId ?? exercise.id;

export const exerciseFamily = (catalog: Exercise[], exerciseId: string): Exercise[] => {
  const target = catalog.find((exercise) => exercise.id === exerciseId);
  if (!target) return [];
  const baseId = baseIdOf(target);
  return catalog.filter((exercise) => baseIdOf(exercise) === baseId);
};

export const alternativesFor = (family: Exercise[], current: Exercise): Exercise[] =>
  family
    .filter((member) => isMachineLike(member.equipment) !== isMachineLike(current.equipment))
    .sort((first, second) => first.name.localeCompare(second.name));
