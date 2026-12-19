import ExerciseProgressScreen from "@app/(app)/exercise-progress/[exerciseId]";
import type { ExerciseEvolutionPoint } from "@entities/load-history";
import { router } from "expo-router";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { press, screenText } from "../../support/screen";

jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);
jest.mock("react-native-reanimated", () => require("react-native-reanimated/mock"));
jest.mock(
  "react-native-safe-area-context",
  () => require("react-native-safe-area-context/jest/mock").default,
);
jest.mock("expo-router", () => ({
  router: { back: jest.fn() },
  useLocalSearchParams: () => ({ exerciseId: "ex-bench-barbell" }),
}));

const mockEvolution: {
  data: ExerciseEvolutionPoint[] | undefined;
  isLoading: boolean;
  isError: boolean;
} = { data: undefined, isLoading: false, isError: false };
const mockUseExerciseEvolution = jest.fn((_exerciseId: string) => mockEvolution);

jest.mock("@entities/load-history", () => ({
  ...jest.requireActual("@entities/load-history"),
  useExerciseEvolution: (exerciseId: string) => mockUseExerciseEvolution(exerciseId),
}));
jest.mock("@entities/exercise", () => ({
  useExercises: () => ({
    data: jest.requireActual("@entities/exercise/catalog").EXERCISE_CATALOG,
    isLoading: false,
  }),
}));

const point = (
  day: number,
  weight: number,
  reps: number,
  e1rm: number,
): ExerciseEvolutionPoint => ({
  sessionId: `s-${day}`,
  performedAt: `2026-11-${String(day).padStart(2, "0")}T12:00:00.000Z`,
  weight,
  reps,
  e1rm,
});

const renderScreen = async (): Promise<ReactTestRenderer> => {
  let renderer: ReactTestRenderer | undefined;
  await act(async () => {
    renderer = create(<ExerciseProgressScreen />);
  });
  if (!renderer) throw new Error("exercise progress did not render");
  return renderer;
};

describe("ExerciseProgressScreen", () => {
  beforeEach(() => {
    Object.assign(mockEvolution, { data: undefined, isLoading: false, isError: false });
    jest.clearAllMocks();
  });

  it("shows the latest best load, the gain since the first session and the last five sessions", async () => {
    mockEvolution.data = [
      point(1, 70, 10, 93.3),
      point(3, 72.5, 8, 91.8),
      point(5, 75, 8, 95),
      point(8, 75, 9, 97.5),
      point(10, 77.5, 8, 98.2),
      point(12, 80, 8, 101.3),
    ];
    const renderer = await renderScreen();
    const text = screenText(renderer);

    expect(mockUseExerciseEvolution).toHaveBeenCalledWith("ex-bench-barbell");
    expect(text).toContain("Supino reto");
    expect(text).toContain("+10 kg");
    expect(text).toContain("Últimas sessões");
    expect(text).toContain("12/11 · 80 kg × 8 · 1RM est. 101,3 kg");
    expect(text).toContain("10/11 · 77,5 kg × 8 · 1RM est. 98,2 kg");
    expect(text).not.toContain("01/11 ·");
    expect(text.indexOf("12/11 ·")).toBeLessThan(text.indexOf("03/11 ·"));

    await press(renderer, "Voltar");
    expect(router.back).toHaveBeenCalled();
  });

  it("tells the student there is no history yet", async () => {
    mockEvolution.data = [];
    const text = screenText(await renderScreen());

    expect(text).toContain("Você ainda não registrou séries deste exercício.");
  });

  it("says the evolution could not load", async () => {
    mockEvolution.isError = true;
    const text = screenText(await renderScreen());

    expect(text).toContain("Não foi possível carregar a evolução. Tente de novo.");
  });

  it("shows only the title while loading", async () => {
    mockEvolution.isLoading = true;
    const text = screenText(await renderScreen());

    expect(text).toContain("Supino reto");
    expect(text).not.toContain("Últimas sessões");
  });
});
