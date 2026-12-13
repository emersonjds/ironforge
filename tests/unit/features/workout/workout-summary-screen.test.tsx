import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { TextInput } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { router } from "expo-router";
import { STORAGE_KEYS } from "@lib/storage/keys";
import type { SetLog } from "@entities/session";
import type { StoredSession } from "@features/workout/hooks/use-last-finished-session";
import { WorkoutSummaryScreen } from "@features/workout/screens/workout-summary-screen";
import { press, screenText } from "../../../support/screen";

jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);
jest.mock("react-native-reanimated", () => require("react-native-reanimated/mock"));
jest.mock("react-native-safe-area-context", () => require("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-router", () => ({ router: { replace: jest.fn() } }));

const set = (overrides: Partial<SetLog>): SetLog => ({
  id: "set-1",
  sessionId: "session-1",
  exerciseId: "ex-bench-barbell",
  planExerciseId: "pe-1",
  assignedPlanId: null,
  setIndex: 1,
  type: "working",
  weight: 100,
  reps: 8,
  rir: 2,
  restTakenSeconds: null,
  completedAt: "2026-12-01T10:10:00.000Z",
  notes: null,
  editedAt: null,
  originalWeight: null,
  deletedAt: null,
  syncedAt: null,
  ...overrides,
});

const SESSION: StoredSession = {
  id: "session-1",
  athleteId: "student-a",
  assignedPlanId: null,
  planDayId: "day-push-a",
  startedAt: "2026-12-01T10:00:00.000Z",
  endedAt: "2026-12-01T10:45:00.000Z",
  bodyweightKg: null,
  perceivedFatigue: null,
  notes: "Ombro bem",
  syncedAt: null,
  sets: [set({}), set({ id: "set-2", exerciseId: "ex-incline-db", planExerciseId: "pe-2", weight: 0, reps: 12 })],
};

const storeSession = (session: StoredSession) =>
  AsyncStorage.setItem(STORAGE_KEYS.lastFinishedSession, JSON.stringify(session));

const renderSummary = async (): Promise<ReactTestRenderer> => {
  let renderer: ReactTestRenderer | undefined;
  await act(async () => {
    renderer = create(<WorkoutSummaryScreen />);
  });
  if (!renderer) throw new Error("summary did not render");
  return renderer;
};

describe("WorkoutSummaryScreen", () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    jest.clearAllMocks();
  });

  it("has nothing to summarize without a finished session", async () => {
    const renderer = await renderSummary();

    expect(screenText(renderer)).toContain("Nada pra resumir ainda");
    await press(renderer, "Voltar");
    expect(router.replace).toHaveBeenCalledWith("/(app)");
  });

  it("summarizes the day, marks skipped exercises and saves the comment", async () => {
    await storeSession(SESSION);
    const renderer = await renderSummary();
    const text = screenText(renderer);

    expect(text).toContain("2 séries");
    expect(text).toContain("0.8t");
    expect(text).toContain("100kg× 8");
    expect(text).toContain("× 12");
    expect(text).toContain("não executado");

    const input = renderer.root.findByType(TextInput);
    expect(input.props.value).toBe("Ombro bem");
    await act(async () => input.props.onChangeText("Cansado hoje"));
    await press(renderer, "CONCLUIR SESSÃO");
    const stored = JSON.parse((await AsyncStorage.getItem(STORAGE_KEYS.lastFinishedSession)) ?? "null");
    expect(stored.notes).toBe("Cansado hoje");
    expect(router.replace).toHaveBeenCalledWith("/(app)");
  });

  it("falls back to a generic title for a day outside the plan", async () => {
    await storeSession({ ...SESSION, planDayId: null, notes: null, sets: [set({})] });
    const renderer = await renderSummary();
    const text = screenText(renderer);

    expect(text).toContain("Treino");
    expect(text).toContain("1 série");
    expect(text).not.toContain("não executado");
  });
});
