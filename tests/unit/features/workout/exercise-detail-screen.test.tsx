import type { Exercise } from "@entities/exercise";
import { getExercise } from "@entities/exercise/catalog";
import type { ExerciseDemo } from "@entities/video";
import {
  ExerciseDetailScreen,
  type ExercisePrescription,
} from "@features/workout/screens/exercise-detail-screen";
import { useActiveSessionStore } from "@features/workout/store";
import { useRestTimerStore } from "@features/workout/store-rest-timer";
import { router } from "expo-router";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { hasPressable, press, screenText } from "../../../support/screen";

jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);
jest.mock("react-native-reanimated", () => require("react-native-reanimated/mock"));
jest.mock(
  "react-native-safe-area-context",
  () => require("react-native-safe-area-context/jest/mock").default,
);
jest.mock("expo-router", () => ({ router: { back: jest.fn(), push: jest.fn() } }));
jest.mock("react-native-youtube-iframe", () => () => null);
jest.mock("expo-video", () => ({ useVideoPlayer: jest.fn(), VideoView: () => null }));

const mockExercise: { exercise: Exercise | undefined; isLoading: boolean } = {
  exercise: undefined,
  isLoading: false,
};
const mockDemos: { data: ExerciseDemo[] | undefined } = { data: undefined };
const mockCatalog: { items: Exercise[] } = { items: [] };
const mockUseExerciseDemos = jest.fn((_exerciseId: string) => mockDemos);

jest.mock("@entities/exercise/hooks/use-exercises", () => ({
  useExercises: () => ({ data: mockCatalog.items }),
}));
jest.mock("@entities/exercise", () => ({
  ...jest.requireActual("@entities/exercise"),
  useExercise: (exerciseId: string) => ({
    isLoading: mockExercise.isLoading,
    exercise: mockCatalog.items.find((member) => member.id === exerciseId) ?? mockExercise.exercise,
  }),
}));
jest.mock("@entities/video", () => ({
  ...jest.requireActual("@entities/video"),
  useExerciseDemos: (exerciseId: string) => mockUseExerciseDemos(exerciseId),
  DemoPlayer: () => null,
}));
jest.mock("@entities/session", () => ({
  ...jest.requireActual("@entities/session"),
  logSetRequest: () => new Promise(() => {}),
}));

const BENCH = getExercise("ex-bench-barbell");
if (!BENCH) throw new Error("bench missing from catalog");

const PRESCRIPTION: ExercisePrescription = {
  targetSets: 2,
  repRangeMin: 6,
  repRangeMax: 10,
  targetRir: 2,
  coachNote: "Pausa no peito",
};

const demo = (overrides: Partial<ExerciseDemo>): ExerciseDemo => ({
  exerciseId: "ex-bench-barbell",
  videoId: "video-1",
  title: "Supino",
  source: "youtube",
  performerGender: "all",
  coachNote: null,
  isPrimary: true,
  ownedByCoach: false,
  coach: null,
  playback: {
    kind: "youtube",
    youtubeVideoId: "abc",
    embedUrl: "https://youtube.com/embed/abc",
    watchUrl: "https://youtube.com/watch?v=abc",
    thumbnailUrl: "https://img.youtube.com/abc.jpg",
  },
  ...overrides,
});

const renderDetail = async (
  prescription: ExercisePrescription | null = PRESCRIPTION,
): Promise<ReactTestRenderer> => {
  let renderer: ReactTestRenderer | undefined;
  await act(async () => {
    renderer = create(
      <ExerciseDetailScreen
        exerciseId="ex-bench-barbell"
        planExerciseId="pe-1"
        prescription={prescription}
      />,
    );
  });
  if (!renderer) throw new Error("detail did not render");
  return renderer;
};

describe("ExerciseDetailScreen", () => {
  beforeEach(() => {
    Object.assign(mockExercise, { exercise: BENCH, isLoading: false });
    mockDemos.data = undefined;
    mockCatalog.items = [];
    useActiveSessionStore.setState({ session: null, pendingAction: null, exerciseChoices: {} });
    jest.clearAllMocks();
  });

  it("shows a spinner and still closes while the exercise loads", async () => {
    Object.assign(mockExercise, { exercise: undefined, isLoading: true });
    const renderer = await renderDetail();

    expect(screenText(renderer)).not.toContain("Músculo primário");
    await press(renderer, "Fechar");
    expect(router.back).toHaveBeenCalled();
  });

  it("explains the exercise without a video outside a workout", async () => {
    mockExercise.exercise = {
      ...BENCH,
      instructions: "1. Deite no banco\nErro comum: tirar o glúteo",
      secondaryMuscles: ["triceps"],
      equipment: "barbell",
      equipmentDetail: "banco reto",
    };
    const renderer = await renderDetail(null);
    const text = screenText(renderer);

    expect(text).toContain("Deite no banco");
    expect(text).toContain("Sem vídeo para este exercício.");
    expect(text).toContain("Músculos secundários");
    expect(text).toContain("Barra olímpica · banco reto");
    expect(text).not.toContain("RIR");
    expect(hasPressable(renderer, "✓ REGISTRAR SÉRIE 1")).toBe(false);
  });

  it("plays the coach demo, switches demos and registers the next set from the workout", async () => {
    mockExercise.exercise = {
      ...BENCH,
      instructions: null,
      secondaryMuscles: [],
      equipment: "band",
      equipmentDetail: null,
    };
    mockDemos.data = [
      demo({
        videoId: "video-coach",
        ownedByCoach: true,
        coach: { id: "coach-1", name: "Carla", avatarUrl: null },
        coachNote: "Cotovelos a 45 graus",
      }),
      demo({ videoId: "video-catalog", playback: { kind: "unavailable", reason: "processing" } }),
    ];
    useActiveSessionStore.setState({
      session: {
        id: "session-1",
        athleteId: "athlete-1",
        assignedPlanId: null,
        planDayId: "day-1",
        startedAt: new Date().toISOString(),
        endedAt: null,
        bodyweightKg: null,
        perceivedFatigue: null,
        notes: null,
        syncedAt: null,
        sets: [],
      },
    });
    useRestTimerStore.setState({ endsAt: Date.now() - 1000 });
    const renderer = await renderDetail();
    const text = screenText(renderer);

    expect(text).toContain("DESCANSO ACABOU");
    expect(text).toContain("2×6–10 · RIR 2");
    expect(text).toContain("Pausa no peito");
    expect(text).toContain("Carla · seu personal");
    expect(text).toContain("Cotovelos a 45 graus");
    expect(text).toContain("Elástico");
    expect(text).not.toContain("Sem vídeo para este exercício.");

    await press(renderer, "Demonstração do catálogo");
    expect(screenText(renderer)).not.toContain("Cotovelos a 45 graus");

    await press(renderer, "✓ REGISTRAR SÉRIE 1");
    expect(useActiveSessionStore.getState().pendingAction).toEqual({
      type: "openKeypad",
      planExerciseId: "pe-1",
      setIndex: 1,
    });
    expect(router.back).toHaveBeenCalled();
    expect(hasPressable(renderer, "Fechar e voltar ao treino")).toBe(true);
  });

  describe("machine or free", () => {
    const variation = (id: string, name: string, equipment: Exercise["equipment"]): Exercise => ({
      ...BENCH,
      id,
      name,
      equipment,
      baseExerciseId: "ex-bench-barbell",
    });
    const MACHINE = variation("ex-bench-machine", "Supino na máquina", "machine");
    const SMITH = variation("ex-bench-smith", "Supino no Smith", "smith");
    const DUMBBELL = variation("ex-bench-dumbbell", "Supino com halteres", "dumbbell");

    const startWorkout = () =>
      useActiveSessionStore.setState({
        session: {
          id: "session-1",
          athleteId: "athlete-1",
          assignedPlanId: null,
          planDayId: "day-1",
          startedAt: new Date().toISOString(),
          endedAt: null,
          bodyweightKg: null,
          perceivedFatigue: null,
          notes: null,
          syncedAt: null,
          sets: [],
        },
        exerciseChoices: {},
      });
    const logBenchSet = (setIndex: number) =>
      useActiveSessionStore.getState().logSet({
        planExerciseId: "pe-1",
        exerciseId: "ex-bench-barbell",
        setIndex,
        weight: 60,
        reps: 8,
        rir: 2,
        restTakenSeconds: 90,
      });

    it("hides the choice when the family has a single mode", async () => {
      mockCatalog.items = [BENCH, DUMBBELL];
      const renderer = await renderDetail();

      expect(hasPressable(renderer, "Fazer na máquina")).toBe(false);
      expect(hasPressable(renderer, "Fazer livre")).toBe(false);
    });

    it("swaps to the only machine member and logs the next sets under it", async () => {
      mockCatalog.items = [BENCH, MACHINE, DUMBBELL];
      startWorkout();
      const renderer = await renderDetail();
      const earlierSet = logBenchSet(1);

      await press(renderer, "Fazer na máquina");

      expect(screenText(renderer)).toContain("Supino na máquina");
      expect(mockUseExerciseDemos).toHaveBeenLastCalledWith("ex-bench-machine");
      const laterSet = logBenchSet(2);
      expect(earlierSet.exerciseId).toBe("ex-bench-barbell");
      expect(laterSet.exerciseId).toBe("ex-bench-machine");
      expect(laterSet.planExerciseId).toBe("pe-1");
    });

    it("opens the load evolution of the chosen variation", async () => {
      mockCatalog.items = [BENCH, MACHINE, DUMBBELL];
      startWorkout();
      const renderer = await renderDetail();

      await press(renderer, "Fazer na máquina");
      await press(renderer, "Ver evolução de carga");

      expect(router.push).toHaveBeenCalledWith("/exercise-progress/ex-bench-machine");
    });

    it("lets the student pick among several members of the other mode", async () => {
      mockCatalog.items = [BENCH, MACHINE, SMITH];
      startWorkout();
      const renderer = await renderDetail();

      await press(renderer, "Fazer na máquina");
      expect(screenText(renderer)).toContain("Barra guiada (Smith)");
      await press(renderer, "Supino no Smith");

      expect(mockUseExerciseDemos).toHaveBeenLastCalledWith("ex-bench-smith");
      expect(logBenchSet(1).exerciseId).toBe("ex-bench-smith");

      await press(renderer, "Fazer livre");
      expect(mockUseExerciseDemos).toHaveBeenLastCalledWith("ex-bench-barbell");
    });
  });
});
