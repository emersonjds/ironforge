import { useExercise } from "@entities/exercise";
import { getExercise } from "@entities/exercise/catalog";
import { useLoadHistoryStore } from "@entities/load-history";
import { fetchLoadHistory, type RemoteLoadHistoryEntry } from "@entities/load-history/api";
import type { AssignedPlan, PlanDay, PlanExercise } from "@entities/plan";
import {
  PENDING_SETS_NOTICE_DELAY_MS,
  WorkoutLoggerScreen,
} from "@features/workout/screens/workout-logger-screen";
import { useActiveSessionStore } from "@features/workout/store";
import { useRestTimerStore } from "@features/workout/store-rest-timer";
import { haptics } from "@lib/haptics";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { router } from "expo-router";
import type { ReactElement } from "react";
import { ActivityIndicator, Alert, type AlertButton } from "react-native";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { ASSIGNED_PLAN } from "../../../support/assigned-plan";
import { press, screenText, textOf } from "../../../support/screen";

jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);
jest.mock("react-native-reanimated", () => require("react-native-reanimated/mock"));
jest.mock(
  "react-native-safe-area-context",
  () => require("react-native-safe-area-context/jest/mock").default,
);
jest.mock("expo-router", () => {
  const { useEffect } = jest.requireActual<typeof import("react")>("react");
  return {
    router: { dismiss: jest.fn(), replace: jest.fn(), push: jest.fn() },
    useFocusEffect: (effect: () => void) => useEffect(effect, [effect]),
  };
});
jest.mock("@entities/exercise", () => ({ useExercise: jest.fn() }));
jest.mock("@entities/load-history/api", () => ({
  ...jest.requireActual("@entities/load-history/api"),
  fetchLoadHistory: jest.fn(),
}));
jest.mock("@entities/session", () => ({
  ...jest.requireActual("@entities/session"),
  startSessionRequest: jest.fn(() => new Promise(() => undefined)),
  finishSessionRequest: jest.fn(() => new Promise(() => undefined)),
  logSetRequest: jest.fn(() => new Promise(() => undefined)),
}));

const planExercise = (overrides: Partial<PlanExercise>): PlanExercise => ({
  id: "pe-1",
  exerciseId: "ex-bench-barbell",
  order: 0,
  targetSets: 2,
  repRangeMin: 6,
  repRangeMax: 10,
  restSeconds: 90,
  targetRir: 2,
  isSupersetWith: null,
  coachNote: "Desça controlado",
  ...overrides,
});

const planDayWith = (exercises: PlanExercise[]): PlanDay => ({
  id: "day-1",
  slotLabel: "A",
  slotIndex: 0,
  name: "Peito e tríceps",
  targetDaysOfWeek: [],
  exercises,
});

const TWO_EXERCISES = planDayWith([
  planExercise({}),
  planExercise({
    id: "pe-2",
    exerciseId: "ex-incline-db",
    order: 1,
    targetSets: 1,
    coachNote: null,
  }),
]);

const startWith = (planDay: PlanDay | null, sessionId = "session-1"): void => {
  useActiveSessionStore.setState({
    planDay,
    currentExerciseIndex: 0,
    pendingAction: null,
    session: planDay
      ? {
          id: sessionId,
          athleteId: "athlete-1",
          assignedPlanId: null,
          planDayId: planDay.id,
          startedAt: new Date().toISOString(),
          endedAt: null,
          bodyweightKg: null,
          perceivedFatigue: null,
          notes: null,
          syncedAt: null,
          sets: [],
        }
      : null,
  });
};

let queryClient = new QueryClient();

const withQueryClient = (screen: ReactElement): ReactElement => (
  <QueryClientProvider client={queryClient}>{screen}</QueryClientProvider>
);

const renderLogger = async (): Promise<ReactTestRenderer> => {
  let renderer: ReactTestRenderer | undefined;
  await act(async () => {
    renderer = create(withQueryClient(<WorkoutLoggerScreen />));
  });
  if (!renderer) throw new Error("logger did not render");
  return renderer;
};

interface TouchableProps {
  accessibilityLabel?: string;
  accessibilityHint?: string;
  accessibilityActions?: { name: string; label: string }[];
  onPress?: () => unknown;
  onLongPress?: () => void;
  onAccessibilityAction?: (event: { nativeEvent: { actionName: string } }) => void;
}

const findByLabelStart = (renderer: ReactTestRenderer, prefix: string): TouchableProps => {
  const found = renderer.root.findAll(
    (node) =>
      typeof node.type !== "string" &&
      typeof node.props.onPress === "function" &&
      typeof node.props.accessibilityLabel === "string" &&
      node.props.accessibilityLabel.startsWith(prefix),
  )[0];
  if (!found) throw new Error(`nothing labelled "${prefix}…"`);
  const props: TouchableProps = found.props as TouchableProps;
  return props;
};

const pressLabelStart = async (
  renderer: ReactTestRenderer,
  prefix: string,
  handler: "onPress" | "onLongPress" = "onPress",
): Promise<void> => {
  const target = findByLabelStart(renderer, prefix);
  await act(async () => target[handler]?.());
};

const confirmKeypad = async (renderer: ReactTestRenderer): Promise<void> => {
  await press(renderer, "próximo →");
  await press(renderer, "próximo →");
  await press(renderer, "✓ confirmar série");
};

const logSet = async (
  renderer: ReactTestRenderer,
  setNumber: number,
  kgKeys: string[],
): Promise<void> => {
  await pressLabelStart(renderer, `Série ${setNumber}, prevista`);
  await press(renderer, "⌫");
  for (const key of kgKeys) await press(renderer, key);
  await press(renderer, "próximo →");
  await press(renderer, "próximo →");
  await press(renderer, "✓ confirmar série");
};

const alertButton = (text: string): AlertButton => {
  const buttons = jest.mocked(Alert.alert).mock.calls.at(-1)?.[2] ?? [];
  const button = buttons.find((candidate) => candidate.text === text);
  if (!button?.onPress) throw new Error(`alert has no "${text}" button`);
  return button;
};

describe("WorkoutLoggerScreen", () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    jest.useFakeTimers();
    useRestTimerStore.setState(useRestTimerStore.getInitialState());
    useLoadHistoryStore.setState({ entries: {} });
    jest.mocked(fetchLoadHistory).mockRejectedValue(new Error("offline"));
    queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
    jest.mocked(useExercise).mockImplementation((exerciseId) => ({
      exercise: exerciseId ? (getExercise(exerciseId) ?? null) : null,
      isLoading: false,
      isError: false,
    }));
  });
  afterEach(() => {
    jest.useRealTimers();
    jest.clearAllMocks();
  });

  it("sends the student home when there is no active session", async () => {
    startWith(null);
    const renderer = await renderLogger();

    expect(screenText(renderer)).toContain("Nenhuma sessão ativa");
    await press(renderer, "voltar para home");
    expect(router.dismiss).toHaveBeenCalled();
  });

  it("says the exercise could not load when the catalog has no match", async () => {
    startWith(planDayWith([planExercise({ exerciseId: "missing" })]));
    const renderer = await renderLogger();

    expect(screenText(renderer)).toContain("Não foi possível carregar este exercício agora.");
  });

  it("shows how many sets wait for a connection and hides it once they sync", async () => {
    startWith(TWO_EXERCISES);
    const renderer = await renderLogger();
    expect(screenText(renderer)).not.toContain("aguardando conexão");

    await logSet(renderer, 1, ["1", "0", "0"]);
    expect(screenText(renderer)).not.toContain("aguardando conexão");
    await act(async () => {
      jest.advanceTimersByTime(PENDING_SETS_NOTICE_DELAY_MS);
    });
    expect(screenText(renderer)).toContain("1 série aguardando conexão");
    await logSet(renderer, 2, ["1", "0", "0"]);
    expect(screenText(renderer)).toContain("2 séries aguardando conexão");

    await act(async () => {
      const session = useActiveSessionStore.getState().session;
      if (!session) throw new Error("no session");
      useActiveSessionStore.setState({
        session: {
          ...session,
          sets: session.sets.map((setLog) => ({ ...setLog, syncedAt: "2026-08-27T10:06:00.000Z" })),
        },
      });
    });
    expect(screenText(renderer)).not.toContain("aguardando conexão");
  });

  it("shows a spinner while the exercise is still loading", async () => {
    startWith(TWO_EXERCISES);
    jest.mocked(useExercise).mockReturnValue({ exercise: null, isLoading: true, isError: false });
    const renderer = await renderLogger();

    expect(renderer.root.findAllByType(ActivityIndicator)).toHaveLength(1);
  });

  it("draws the exercise once it finishes loading", async () => {
    startWith(TWO_EXERCISES);
    const loaded = jest.mocked(useExercise).getMockImplementation();
    jest.mocked(useExercise).mockReturnValue({ exercise: null, isLoading: true, isError: false });
    const renderer = await renderLogger();

    const consoleError = jest.spyOn(console, "error").mockImplementation(() => undefined);
    if (loaded) jest.mocked(useExercise).mockImplementation(loaded);
    await act(async () => renderer.update(withQueryClient(<WorkoutLoggerScreen />)));

    expect(screenText(renderer)).toContain(getExercise("ex-bench-barbell")?.name);
    expect(consoleError.mock.calls.flat().join(" ")).not.toContain("order of Hooks");
    consoleError.mockRestore();
  });

  it("logs every set, flags a record, rests and finishes on the summary", async () => {
    startWith(TWO_EXERCISES);
    const renderer = await renderLogger();
    expect(screenText(renderer)).toContain(getExercise("ex-bench-barbell")?.name);

    await logSet(renderer, 1, ["6", "0"]);
    expect(screenText(renderer)).toContain("60×6");
    await logSet(renderer, 2, ["7", "0"]);
    expect(screenText(renderer)).toContain("Novo recorde");
    expect(screenText(renderer)).toContain("Exercício concluído");
    await press(renderer, "+15s");
    await press(renderer, "-15s");
    await act(async () => jest.advanceTimersByTime(1000));
    await press(renderer, "pular");
    expect(screenText(renderer)).not.toContain("pular");

    await press(renderer, "Próximo exercício");
    expect(screenText(renderer)).toContain(getExercise("ex-incline-db")?.name);
    await logSet(renderer, 1, ["2", "0"]);
    await press(renderer, "Exercício anterior");
    expect(screenText(renderer)).toContain("exercício 1 de 2");
    await press(renderer, "Próximo exercício");
    await press(renderer, "Finalizar treino");

    expect(router.replace).toHaveBeenCalledWith("/(workout)/summary");
  });

  it("opens the exercise details with the plan targets", async () => {
    startWith(TWO_EXERCISES);
    const renderer = await renderLogger();

    await press(renderer, `Detalhes de ${getExercise("ex-bench-barbell")?.name}`);

    expect(router.push).toHaveBeenCalledWith({
      pathname: "/(workout)/exercise/[planExerciseId]",
      params: expect.objectContaining({
        planExerciseId: "pe-1",
        coachNote: "Desça controlado",
        targetSets: "2",
      }),
    });
  });

  it("opens the keypad straight away when the details screen asked to log a set", async () => {
    startWith(TWO_EXERCISES);
    useActiveSessionStore.setState({
      pendingAction: { type: "openKeypad", planExerciseId: "pe-1", setIndex: 1 },
    });
    const renderer = await renderLogger();

    expect(screenText(renderer)).toContain("próximo →");
    expect(useActiveSessionStore.getState().pendingAction).toBeNull();
  });

  it("tags a superset and holds the rest timer until the partner is done", async () => {
    startWith(
      planDayWith([
        planExercise({ isSupersetWith: "pe-2", targetSets: 1 }),
        planExercise({
          id: "pe-2",
          exerciseId: "ex-incline-db",
          order: 1,
          isSupersetWith: "pe-1",
          targetSets: 1,
        }),
      ]),
    );
    const renderer = await renderLogger();
    expect(screenText(renderer)).toContain(`SUPERSET · com ${getExercise("ex-incline-db")?.name}`);

    await logSet(renderer, 1, ["5", "0"]);

    expect(screenText(renderer)).not.toContain("pular");
  });

  it("discards the workout from the close confirmation", async () => {
    startWith(TWO_EXERCISES);
    const renderer = await renderLogger();

    await press(renderer, "Encerrar treino");
    expect(jest.mocked(Alert.alert).mock.calls[0]?.[1]).toBe("0 séries registradas.");
    await act(async () => alertButton("Descartar").onPress?.());

    expect(useActiveSessionStore.getState().session).toBeNull();
    expect(router.dismiss).toHaveBeenCalled();
  });

  it("saves a partial workout from the close confirmation", async () => {
    startWith(TWO_EXERCISES);
    const renderer = await renderLogger();
    await logSet(renderer, 1, ["6", "0"]);

    await press(renderer, "Encerrar treino");
    expect(jest.mocked(Alert.alert).mock.calls[0]?.[1]).toBe("1 série registrada.");
    await act(async () => alertButton("Salvar e sair").onPress?.());

    expect(router.replace).toHaveBeenCalledWith("/(workout)/summary");
  });

  describe("after a plan change", () => {
    const seedHistory = (exerciseId: string): void => {
      const performedAt = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString();
      useLoadHistoryStore.setState({
        entries: {
          [`athlete-1:${exerciseId}`]: [1, 2].map((setNumber) => ({
            id: `old-${setNumber}`,
            athleteId: "athlete-1",
            exerciseId,
            weight: 80,
            reps: 7,
            rir: 2,
            setType: "working" as const,
            performedAt,
            sessionId: "session-old-plan",
            invalidatedAt: null,
            invalidationReason: null,
          })),
        },
      });
    };

    const loggedWeights = (): number[] =>
      (useActiveSessionStore.getState().session?.sets ?? [])
        .filter((set) => !set.deletedAt)
        .map((set) => set.weight);

    it("shows the last load of the same exercise as anterior and prefills it", async () => {
      seedHistory("ex-bench-barbell");
      startWith(TWO_EXERCISES);
      const renderer = await renderLogger();
      expect(screenText(renderer)).toContain("80×7");

      await pressLabelStart(renderer, "Série 1, prevista", "onPress");
      await press(renderer, "próximo →");
      await press(renderer, "próximo →");
      await press(renderer, "✓ confirmar série");

      expect(loggedWeights()).toEqual([80]);
    });

    it("logs the suggested set in one tap and starts the rest timer", async () => {
      const setLogged = jest.spyOn(haptics, "setLogged");
      seedHistory("ex-bench-barbell");
      startWith(TWO_EXERCISES);
      const renderer = await renderLogger();
      expect(screenText(renderer)).toContain("✓ REGISTRAR SÉRIE 1");
      expect(findByLabelStart(renderer, "Série 1, prevista").accessibilityLabel).toBe(
        "Série 1, prevista 80 quilos, 8 repetições, editar",
      );

      const button = findByLabelStart(renderer, "Registrar série 1");
      expect(button.accessibilityLabel).toBe("Registrar série 1: 80 quilos, 8 repetições");
      expect(button.accessibilityHint).toBe(
        "Toque duas vezes para registrar. Mantenha pressionado para editar.",
      );
      await act(async () => {
        button.onPress?.();
        button.onPress?.();
      });

      const sets = useActiveSessionStore.getState().session?.sets ?? [];
      expect(sets.map((set) => [set.weight, set.reps, set.rir, set.type])).toEqual([
        [80, 8, null, "working"],
      ]);
      expect(screenText(renderer)).not.toContain("próximo →");
      expect(screenText(renderer)).toContain("pular");
      expect(setLogged).toHaveBeenCalledTimes(1);
    });

    it("shows the hint before the first set and hides it after", async () => {
      seedHistory("ex-bench-barbell");
      startWith(TWO_EXERCISES);
      const renderer = await renderLogger();
      expect(screenText(renderer)).toContain("Mesma carga, tente +1 rep");

      await pressLabelStart(renderer, "Registrar série 1");

      expect(screenText(renderer)).not.toContain("Mesma carga, tente +1 rep");
    });

    describe("with the assignment cached", () => {
      const cacheAssignment = (volumeMultiplier: number): void => {
        queryClient.setQueryData<AssignedPlan[]>(
          ["assignments"],
          [
            {
              ...ASSIGNED_PLAN,
              startDate: new Date().toLocaleDateString("sv-SE"),
              days: [TWO_EXERCISES],
              weekConfigs: [{ weekNumber: 1, volumeMultiplier, rir: null, intensityNote: null }],
            },
          ],
        );
      };

      it("holds the load with the deload hint on a deload week", async () => {
        seedHistory("ex-bench-barbell");
        startWith(TWO_EXERCISES);
        cacheAssignment(0.6);
        const renderer = await renderLogger();
        expect(screenText(renderer)).toContain("Semana leve: mantenha a carga");

        await pressLabelStart(renderer, "Registrar série 1");

        expect(
          (useActiveSessionStore.getState().session?.sets ?? []).map((set) => [
            set.weight,
            set.reps,
          ]),
        ).toEqual([[80, 7]]);
      });

      it("keeps the normal progression on a regular week", async () => {
        seedHistory("ex-bench-barbell");
        startWith(TWO_EXERCISES);
        cacheAssignment(1);
        const renderer = await renderLogger();

        expect(screenText(renderer)).toContain("Mesma carga, tente +1 rep");
        expect(screenText(renderer)).not.toContain("Semana leve");
      });
    });

    it("opens the keypad with the suggestion on a long press and logs the edited value", async () => {
      seedHistory("ex-bench-barbell");
      startWith(TWO_EXERCISES);
      const renderer = await renderLogger();

      await pressLabelStart(renderer, "Registrar série 1", "onLongPress");
      expect(screenText(renderer)).toContain("80kg");
      await press(renderer, "+5");
      await press(renderer, "próximo →");
      await press(renderer, "próximo →");
      await press(renderer, "✓ confirmar série");

      expect(loggedWeights()).toEqual([85]);
    });

    it("edits a done row and deletes it after a confirm", async () => {
      seedHistory("ex-bench-barbell");
      startWith(TWO_EXERCISES);
      const renderer = await renderLogger();
      await pressLabelStart(renderer, "Registrar série 1");

      expect(findByLabelStart(renderer, "Série 1 registrada").accessibilityLabel).toBe(
        "Série 1 registrada, 80 quilos, 8 repetições, editar",
      );
      await pressLabelStart(renderer, "Série 1 registrada");
      await press(renderer, "+5");
      await confirmKeypad(renderer);
      expect(loggedWeights()).toEqual([85]);

      await pressLabelStart(renderer, "Série 1 registrada");
      await press(renderer, "Excluir série");
      expect(jest.mocked(Alert.alert).mock.calls.at(-1)?.[0]).toBe("Excluir a série 1?");
      expect(loggedWeights()).toEqual([85]);
      await act(async () => alertButton("Excluir").onPress?.());

      expect(loggedWeights()).toEqual([]);
    });

    it("drops the record badge once a logged set is edited", async () => {
      seedHistory("ex-bench-barbell");
      startWith(TWO_EXERCISES);
      const renderer = await renderLogger();
      await pressLabelStart(renderer, "Registrar série 1");
      await logSet(renderer, 2, ["9", "0"]);
      expect(screenText(renderer)).toContain("Novo recorde");

      await pressLabelStart(renderer, "Série 2 registrada");
      await confirmKeypad(renderer);

      expect(screenText(renderer)).not.toContain("Novo recorde");
    });

    it("draws the load of the log button in white over green", async () => {
      seedHistory("ex-bench-barbell");
      startWith(TWO_EXERCISES);
      const renderer = await renderLogger();
      const load = renderer.root.findAll(
        (node) =>
          typeof node.type !== "string" &&
          textOf(node) === "80kg×8" &&
          node.props.style !== undefined,
      )[0];

      expect(load?.props.style).toMatchObject({ color: "#FFFFFF" });
    });

    it("exposes custom actions on the active and done rows", async () => {
      seedHistory("ex-bench-barbell");
      startWith(TWO_EXERCISES);
      const renderer = await renderLogger();
      const activeRow = findByLabelStart(renderer, "Série 1, prevista");
      expect(activeRow.accessibilityActions?.map((action) => action.label)).toEqual([
        "Registrar como previsto",
        "Editar carga e reps",
      ]);

      await act(async () =>
        activeRow.onAccessibilityAction?.({ nativeEvent: { actionName: "log" } }),
      );
      expect(loggedWeights()).toEqual([80]);

      const doneRow = findByLabelStart(renderer, "Série 1 registrada");
      expect(doneRow.accessibilityActions?.map((action) => action.label)).toEqual([
        "Editar",
        "Excluir",
      ]);
      await act(async () =>
        doneRow.onAccessibilityAction?.({ nativeEvent: { actionName: "edit" } }),
      );
      expect(screenText(renderer)).toContain("Excluir série");
      await act(async () =>
        doneRow.onAccessibilityAction?.({ nativeEvent: { actionName: "delete" } }),
      );
      expect(jest.mocked(Alert.alert).mock.calls.at(-1)?.[0]).toBe("Excluir a série 1?");
    });

    it("logs offline in one tap and only shows the pending notice", async () => {
      seedHistory("ex-bench-barbell");
      startWith(TWO_EXERCISES);
      const renderer = await renderLogger();

      await pressLabelStart(renderer, "Registrar série 1");
      await act(async () => {
        jest.advanceTimersByTime(PENDING_SETS_NOTICE_DELAY_MS);
      });

      expect(findByLabelStart(renderer, "Série 1 registrada")).toBeDefined();
      expect(screenText(renderer)).toContain("1 série aguardando conexão");
      expect(Alert.alert).not.toHaveBeenCalled();
    });

    it("logs the value the student typed over the prefill", async () => {
      seedHistory("ex-bench-barbell");
      startWith(TWO_EXERCISES);
      const renderer = await renderLogger();

      await logSet(renderer, 1, ["9", "0"]);

      expect(loggedWeights()).toEqual([90]);
    });

    it("starts empty for an exercise the student never logged", async () => {
      seedHistory("ex-squat-barbell");
      startWith(TWO_EXERCISES);
      const renderer = await renderLogger();

      expect(screenText(renderer)).not.toContain("80×7");
    });

    it("asks for a load on the first session and logs nothing on tap", async () => {
      startWith(TWO_EXERCISES);
      const renderer = await renderLogger();
      expect(screenText(renderer)).toContain("DEFINIR CARGA");
      expect(screenText(renderer)).toContain("Primeira vez: ache sua carga");

      await press(renderer, "Definir carga da série 1");

      expect(screenText(renderer)).toContain("próximo →");
      expect(loggedWeights()).toEqual([]);
    });

    it("prefills the next set with the set just done", async () => {
      seedHistory("ex-bench-barbell");
      startWith(TWO_EXERCISES);
      const renderer = await renderLogger();
      await pressLabelStart(renderer, "Registrar série 1");

      expect(findByLabelStart(renderer, "Registrar série 2").accessibilityLabel).toBe(
        "Registrar série 2: 80 quilos, 8 repetições",
      );
      await pressLabelStart(renderer, "Registrar série 2");

      const sets = useActiveSessionStore.getState().session?.sets ?? [];
      expect(sets.map((set) => [set.weight, set.reps])).toEqual([
        [80, 8],
        [80, 8],
      ]);
    });

    it("numbers a set after a deleted one past the highest logged index", async () => {
      seedHistory("ex-bench-barbell");
      startWith(TWO_EXERCISES);
      const renderer = await renderLogger();
      await pressLabelStart(renderer, "Registrar série 1");
      await pressLabelStart(renderer, "Registrar série 2");
      await pressLabelStart(renderer, "Série 1 registrada");
      await press(renderer, "Excluir série");
      await act(async () => alertButton("Excluir").onPress?.());

      expect(findByLabelStart(renderer, "Série 2 registrada")).toBeDefined();
      await pressLabelStart(renderer, "Registrar série 3");

      const sets = useActiveSessionStore.getState().setsForExercise(TWO_EXERCISES.exercises[0]!.id);
      expect(sets.map((set) => set.setIndex)).toEqual([2, 3]);
    });
  });
  describe("on a fresh install with history only in the API", () => {
    const CURRENT_SESSION_ID = "6f1c2b9e-1d2a-4c3b-8e4f-5a6b7c8d9e01";

    const remoteRows = (sessionId: string): RemoteLoadHistoryEntry[] =>
      [1, 2].map((setNumber) => ({
        id: `6f1c2b9e-1d2a-4c3b-8e4f-5a6b7c8d9e2${setNumber}`,
        athleteId: "6f1c2b9e-1d2a-4c3b-8e4f-5a6b7c8d9e11",
        exerciseId: "6f1c2b9e-1d2a-4c3b-8e4f-5a6b7c8d9e12",
        sessionId,
        setLogId: `6f1c2b9e-1d2a-4c3b-8e4f-5a6b7c8d9e3${setNumber}`,
        weight: 80,
        reps: 7,
        rir: 2,
        setType: "working",
        performedAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000 + setNumber).toISOString(),
      }));

    const renderFresh = async (): Promise<ReactTestRenderer> => {
      startWith(TWO_EXERCISES, CURRENT_SESSION_ID);
      const renderer = await renderLogger();
      for (let tick = 0; tick < 3; tick += 1) {
        await act(async () => {
          jest.advanceTimersByTime(10);
          await Promise.resolve();
        });
      }
      return renderer;
    };

    const loggedWeights = (): number[] =>
      (useActiveSessionStore.getState().session?.sets ?? [])
        .filter((set) => !set.deletedAt)
        .map((set) => set.weight);

    it("shows the API load as anterior and prefills it", async () => {
      jest
        .mocked(fetchLoadHistory)
        .mockResolvedValue(remoteRows("6f1c2b9e-1d2a-4c3b-8e4f-5a6b7c8d9e02"));
      const renderer = await renderFresh();

      expect(fetchLoadHistory).toHaveBeenCalledWith("ex-bench-barbell");
      expect(screenText(renderer)).toContain("80×7");
      await pressLabelStart(renderer, "Registrar série 1");
      expect(loggedWeights()).toEqual([80]);
    });

    it("never asks the API when the phone has the history", async () => {
      useLoadHistoryStore.setState({
        entries: {
          "athlete-1:ex-bench-barbell": [
            {
              id: "old-1",
              athleteId: "athlete-1",
              exerciseId: "ex-bench-barbell",
              weight: 70,
              reps: 9,
              rir: 2,
              setType: "working",
              performedAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString(),
              sessionId: "session-old",
              invalidatedAt: null,
              invalidationReason: null,
            },
          ],
        },
      });
      jest
        .mocked(fetchLoadHistory)
        .mockResolvedValue(remoteRows("6f1c2b9e-1d2a-4c3b-8e4f-5a6b7c8d9e02"));
      const renderer = await renderFresh();

      expect(fetchLoadHistory).not.toHaveBeenCalled();
      expect(screenText(renderer)).toContain("70×9");
    });

    it("ignores API rows from the session in progress", async () => {
      jest.mocked(fetchLoadHistory).mockResolvedValue(remoteRows(CURRENT_SESSION_ID));
      const renderer = await renderFresh();

      expect(screenText(renderer)).not.toContain("80×7");
    });

    it("shows the range and opens the keypad while the API history loads", async () => {
      jest.mocked(fetchLoadHistory).mockReturnValue(new Promise(() => undefined));
      const renderer = await renderFresh();

      expect(screenText(renderer)).toContain("✓ REGISTRAR SÉRIE 1");
      expect(screenText(renderer)).toContain("REGISTRAR SÉRIE 16-10");
      expect(screenText(renderer)).not.toContain("DEFINIR CARGA");
      expect(screenText(renderer)).not.toContain("Primeira vez: ache sua carga");
      await pressLabelStart(renderer, "Registrar série 1");
      expect(screenText(renderer)).toContain("próximo →");
      expect(loggedWeights()).toEqual([]);
    });

    it("shows nothing when the API cannot be reached", async () => {
      const renderer = await renderFresh();

      expect(fetchLoadHistory).toHaveBeenCalled();
      expect(screenText(renderer)).not.toContain("80×7");
      expect(screenText(renderer)).not.toContain("offline");
    });
  });
});
