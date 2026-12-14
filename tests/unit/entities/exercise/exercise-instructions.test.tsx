import type { Exercise } from "@entities/exercise";
import { EXERCISE_CATALOG } from "@entities/exercise/catalog";
import { useExercise } from "@entities/exercise/hooks/use-exercise";
import { ExerciseInstructions } from "@entities/exercise/ui/exercise-instructions";
import type { ReactElement } from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { screenText } from "../../../support/screen";

const mockExercises: { data: Exercise[] | undefined; isLoading: boolean; isError: boolean } = {
  data: undefined,
  isLoading: false,
  isError: false,
};
jest.mock("@entities/exercise/hooks/use-exercises", () => ({ useExercises: () => mockExercises }));

const render = async (element: ReactElement): Promise<ReactTestRenderer> => {
  let renderer: ReactTestRenderer | undefined;
  await act(async () => {
    renderer = create(element);
  });
  if (!renderer) throw new Error("did not render");
  return renderer;
};

describe("ExerciseInstructions", () => {
  it("numbers the steps and warns about the common mistake", async () => {
    const renderer = await render(
      <ExerciseInstructions steps={["Deite", "Empurre"]} warning="Não tire o quadril" />,
    );
    expect(screenText(renderer)).toBe("Como executar1Deite2EmpurreErro comumNão tire o quadril");
    expect(
      renderer.root.findAll((node) => node.props.accessibilityLabel === "Passo 2 de 2. Empurre")
        .length,
    ).toBeGreaterThan(0);
  });

  it("can hide the label and has no warning box without a warning", async () => {
    const renderer = await render(
      <ExerciseInstructions steps={["Deite"]} warning={null} showLabel={false} />,
    );
    expect(screenText(renderer)).toBe("1Deite");
  });
});

describe("useExercise", () => {
  const Probe = ({ exerciseId }: { exerciseId: string | null }) => {
    const { exercise } = useExercise(exerciseId);
    return <>{exercise ? exercise.name : "none"}</>;
  };

  it("finds the exercise by id once the catalog is loaded", async () => {
    mockExercises.data = EXERCISE_CATALOG;
    const bench = EXERCISE_CATALOG.find((exercise) => exercise.id === "ex-bench-barbell");
    expect(screenText(await render(<Probe exerciseId="ex-bench-barbell" />))).toBe(bench?.name);
    expect(screenText(await render(<Probe exerciseId="ex-missing" />))).toBe("none");
    expect(screenText(await render(<Probe exerciseId={null} />))).toBe("none");
  });

  it("returns nothing before the catalog loads", async () => {
    mockExercises.data = undefined;
    expect(screenText(await render(<Probe exerciseId="ex-bench-barbell" />))).toBe("none");
  });
});
