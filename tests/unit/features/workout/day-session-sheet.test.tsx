import type { AssignedPlan } from "@entities/plan";
import type { SetLog } from "@entities/session";
import { DaySessionSheet } from "@features/workout/components/day-session-sheet";
import type { StoredSession } from "@features/workout/hooks/use-last-finished-session";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { ASSIGNED_PLAN, findApiExercise, INCLINE_ID } from "../../../support/assigned-plan";
import { screenText } from "../../../support/screen";

jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);
jest.mock("@entities/plan", () => ({
  ...jest.requireActual("@entities/plan"),
  useAssignments: () => mockAssignments,
}));
jest.mock("@entities/exercise", () => ({
  ...jest.requireActual("@entities/exercise"),
  useExercise: (exerciseId: string | null) =>
    mockFindExercise(exerciseId === mockInclineId ? null : exerciseId),
}));

const mockAssignments: { data: AssignedPlan[] | undefined } = { data: [ASSIGNED_PLAN] };
const mockFindExercise = findApiExercise;
const mockInclineId = INCLINE_ID;

const SET: SetLog = {
  id: "set-1",
  sessionId: "session-1",
  exerciseId: "a1b2c3d4-0000-4000-8000-00000000be01",
  planExerciseId: "a1b2c3d4-0000-4000-8000-0000000000e1",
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
};

const SESSION: StoredSession = {
  id: "session-1",
  athleteId: "student-a",
  assignedPlanId: null,
  planDayId: "a1b2c3d4-0000-4000-8000-0000000000d1",
  startedAt: "2026-12-01T10:00:00.000Z",
  endedAt: "2026-12-01T11:00:00.000Z",
  bodyweightKg: null,
  notes: null,
  perceivedFatigue: null,
  syncedAt: null,
  sets: [SET, { ...SET, id: "set-2", setIndex: 2, weight: 90, reps: 10, rir: null }],
};

const renderSheet = async (
  session: StoredSession | null,
  visible = true,
): Promise<{ renderer: ReactTestRenderer; onClose: jest.Mock }> => {
  const onClose = jest.fn();
  let renderer: ReactTestRenderer | undefined;
  await act(async () => {
    renderer = create(
      <DaySessionSheet
        visible={visible}
        session={session}
        dateLabel="SEG, 1 DEZ"
        onClose={onClose}
      />,
    );
  });
  if (!renderer) throw new Error("sheet did not render");
  return { renderer, onClose };
};

describe("DaySessionSheet", () => {
  it("renders nothing while hidden", async () => {
    const { renderer } = await renderSheet(SESSION, false);
    expect(renderer.root.children).toEqual([]);
  });

  it("says nothing was logged on an empty day and closes from the backdrop", async () => {
    const { renderer, onClose } = await renderSheet(null);
    const text = screenText(renderer);
    expect(text).toContain("SEG, 1 DEZ");
    expect(text).toContain("Treino");
    expect(text).toContain("Nenhum treino registrado neste dia.");
    expect(text).not.toContain("Duração");
    const backdrop = renderer.root.findAll((node) => node.props.onPress === onClose)[0]?.props
      .onPress;
    if (!backdrop) throw new Error("no backdrop");
    await act(async () => backdrop());
    expect(onClose).toHaveBeenCalled();
  });

  it("lists the sets per exercise with duration and volume", async () => {
    const { renderer } = await renderSheet(SESSION);
    const text = screenText(renderer);
    expect(text).toContain("Duração");
    expect(text).toContain("1700kg");
    expect(text).toContain("Peito e tríceps");
    expect(text).toContain("Supino reto com barra");
    expect(text).toContain("—");
    expect(text).toContain("Exercício");
    expect(text).toContain("nenhuma série registrada");
  });

  it("groups the logged sets by exercise when the plan is not in cache", async () => {
    mockAssignments.data = undefined;
    const { renderer } = await renderSheet(SESSION);
    const text = screenText(renderer);
    mockAssignments.data = [ASSIGNED_PLAN];

    expect(text).toContain("Treino");
    expect(text).toContain("Supino reto com barra");
    expect(text).toContain("90");
    expect(text).not.toContain("nenhuma série registrada");
  });

  it("falls back to a generic title for a day outside the plan", async () => {
    const { renderer } = await renderSheet({ ...SESSION, planDayId: "day-gone" });
    expect(screenText(renderer)).toContain("Treino");
    expect(screenText(renderer)).toContain("Supino reto com barra");
    expect(screenText(renderer)).not.toContain("nenhuma série registrada");
  });
});
