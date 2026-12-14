import { useExercise } from "@entities/exercise";
import { Text } from "@ui/index";

interface ExerciseNameProps {
  exerciseId: string;
  className: string;
}

export function ExerciseName({ exerciseId, className }: ExerciseNameProps) {
  const { exercise } = useExercise(exerciseId);
  return <Text className={className}>{exercise?.name ?? "Exercício"}</Text>;
}
