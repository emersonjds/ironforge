import ExerciseDetailRoute from "@app/(workout)/exercise/[planExerciseId]";
import type { ExercisePrescription } from "@features/workout/screens/exercise-detail-screen";
import { useLocalSearchParams } from "expo-router";
import { act, create } from "react-test-renderer";

jest.mock("expo-router", () => ({ useLocalSearchParams: jest.fn() }));

const mockScreen = jest.fn(
  (_props: {
    exerciseId: string;
    planExerciseId: string;
    prescription: ExercisePrescription | null;
  }) => null,
);
jest.mock("@features/workout/screens/exercise-detail-screen", () => ({
  ExerciseDetailScreen: (props: {
    exerciseId: string;
    planExerciseId: string;
    prescription: ExercisePrescription | null;
  }) => mockScreen(props),
}));

const renderRoute = async (params: Record<string, string>): Promise<void> => {
  jest.mocked(useLocalSearchParams).mockReturnValue(params);
  await act(async () => {
    create(<ExerciseDetailRoute />);
  });
};

describe("ExerciseDetailRoute", () => {
  it("parses the prescription from the route params", async () => {
    await renderRoute({
      planExerciseId: "pe-1",
      exerciseId: "ex-bench-barbell",
      targetSets: "3",
      repRangeMin: "6",
      repRangeMax: "10",
      targetRir: "2",
      coachNote: "Pausa no peito",
    });
    expect(mockScreen).toHaveBeenLastCalledWith({
      exerciseId: "ex-bench-barbell",
      planExerciseId: "pe-1",
      prescription: {
        targetSets: 3,
        repRangeMin: 6,
        repRangeMax: 10,
        targetRir: 2,
        coachNote: "Pausa no peito",
      },
    });
  });

  it("defaults the coach note to null and drops the prescription without target sets", async () => {
    await renderRoute({
      planExerciseId: "pe-1",
      exerciseId: "ex-bench-barbell",
      targetSets: "3",
      repRangeMin: "6",
      repRangeMax: "10",
      targetRir: "2",
    });
    expect(mockScreen.mock.calls.at(-1)?.[0].prescription?.coachNote).toBeNull();
    await renderRoute({ planExerciseId: "pe-1", exerciseId: "ex-bench-barbell" });
    expect(mockScreen.mock.calls.at(-1)?.[0].prescription).toBeNull();
  });
});
