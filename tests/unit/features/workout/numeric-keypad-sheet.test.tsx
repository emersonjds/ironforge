import {
  type KeypadValues,
  NumericKeypadSheet,
} from "@features/workout/components/numeric-keypad-sheet";
import { haptics } from "@lib/haptics";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { press, screenText } from "../../../support/screen";

jest.mock("react-native-reanimated", () => require("react-native-reanimated/mock"));

const INITIAL = { kg: 60, reps: 8, rir: 2 };

const renderKeypad = async (
  previous: { kg: number; reps: number; rir: number | null } | null = null,
): Promise<{
  renderer: ReactTestRenderer;
  onConfirm: jest.Mock<void, [KeypadValues]>;
  onClose: jest.Mock;
}> => {
  const onConfirm = jest.fn<void, [KeypadValues]>();
  const onClose = jest.fn();
  let renderer: ReactTestRenderer | undefined;
  await act(async () => {
    renderer = create(
      <NumericKeypadSheet
        visible
        initial={INITIAL}
        previous={previous}
        suggestion={previous ? { weight: 62.5, reps: 8, note: "Suba 2,5kg" } : null}
        onClose={onClose}
        onConfirm={onConfirm}
      />,
    );
  });
  if (!renderer) throw new Error("keypad did not render");
  return { renderer, onConfirm, onClose };
};

const tapAll = async (renderer: ReactTestRenderer, keys: string[]): Promise<void> => {
  for (const key of keys) await press(renderer, key);
};

describe("NumericKeypadSheet", () => {
  it("logs typed weight, reps and rir after walking the three fields", async () => {
    const { renderer, onConfirm } = await renderKeypad();
    expect(screenText(renderer)).toContain("60kg");

    await tapAll(renderer, ["⌫", "⌫", "7", "2", ".", ".", "5", "próximo →"]);
    await tapAll(renderer, ["⌫", "1", "0", "próximo →"]);
    expect(screenText(renderer)).toContain("quantas reps ainda sobravam");
    await tapAll(renderer, ["9", "✓ confirmar série"]);

    expect(onConfirm).toHaveBeenCalledWith({ kg: 72.5, reps: 10, rir: 5 });
  });

  it("replaces the suggested value with the first typed digit of each field", async () => {
    const { renderer, onConfirm } = await renderKeypad();

    await tapAll(renderer, [
      "4",
      "0",
      "próximo →",
      "1",
      "0",
      "próximo →",
      "1",
      "✓ confirmar série",
    ]);

    expect(onConfirm).toHaveBeenCalledWith({ kg: 40, reps: 10, rir: 1 });
  });

  it("keeps the suggested reps when zero is typed", async () => {
    const { renderer, onConfirm } = await renderKeypad();

    await tapAll(renderer, ["REPS", "0", "próximo →", "✓ confirmar série"]);

    expect(onConfirm).toHaveBeenCalledWith({ kg: 60, reps: 8, rir: 2 });
  });

  it("never steps the reps below one", async () => {
    const { renderer, onConfirm } = await renderKeypad();

    await tapAll(renderer, ["REPS", "1", "-1", "próximo →", "✓ confirmar série"]);

    expect(onConfirm).toHaveBeenCalledWith({ kg: 60, reps: 1, rir: 2 });
  });

  it("steps from the value being typed", async () => {
    const { renderer, onConfirm } = await renderKeypad();

    await tapAll(renderer, ["4", "0", "+2.5", "próximo →", "próximo →", "✓ confirmar série"]);

    expect(onConfirm).toHaveBeenCalledWith({ kg: 42.5, reps: 8, rir: 2 });
  });

  it("caps the load at the heaviest value the API stores", async () => {
    const { renderer, onConfirm } = await renderKeypad();

    await tapAll(renderer, [
      "9",
      "9",
      "9",
      "9",
      "9",
      "próximo →",
      "próximo →",
      "✓ confirmar série",
    ]);

    expect(onConfirm).toHaveBeenCalledWith({ kg: 9999.5, reps: 8, rir: 2 });
  });

  it("accepts at most three digits of reps", async () => {
    const { renderer, onConfirm } = await renderKeypad();

    await tapAll(renderer, ["REPS", "1", "2", "3", "4", "próximo →", "✓ confirmar série"]);

    expect(onConfirm).toHaveBeenCalledWith({ kg: 60, reps: 123, rir: 2 });
  });

  it("adjusts each field with the quick keys and keeps values at zero or above", async () => {
    const { renderer, onConfirm } = await renderKeypad();

    await tapAll(renderer, ["+5", "+2.5", "-2.5", "-5", "-5"]);
    expect(screenText(renderer)).toContain("55kg");
    await tapAll(renderer, [
      "REPS",
      "+1",
      "-1",
      "-1",
      "RIR",
      "+1",
      "+1",
      "+1",
      "+1",
      "-1",
      "✓ confirmar série",
    ]);

    expect(onConfirm).toHaveBeenCalledWith({ kg: 55, reps: 7, rir: 4 });
  });

  it("keeps the old value when the typed buffer is cleared", async () => {
    const { renderer, onConfirm } = await renderKeypad();

    await tapAll(renderer, ["⌫", "⌫", "⌫", "REPS", "⌫", "0", "5", "RIR", "⌫", "✓ confirmar série"]);

    expect(onConfirm).toHaveBeenCalledWith({ kg: 60, reps: 5, rir: 2 });
  });

  it("repeats the previous set in one tap and shows the suggestion note", async () => {
    const { renderer, onConfirm } = await renderKeypad({ kg: 60, reps: 8, rir: null });
    expect(screenText(renderer)).toContain("Suba 2,5kg");

    await press(renderer, "= ANTERIOR60kg × 8Suba 2,5kg");

    expect(onConfirm).toHaveBeenCalledWith({ kg: 60, reps: 8, rir: null });
  });

  it("caps typed weight at six characters", async () => {
    const { renderer } = await renderKeypad();

    await tapAll(renderer, ["8", "4", "6", ".", "2", "3", "1"]);

    expect(screenText(renderer)).toContain("846.23");
    expect(screenText(renderer)).not.toContain("846.231");
  });

  it("closes when the backdrop is tapped", async () => {
    const { renderer, onClose } = await renderKeypad();
    const backdrop = renderer.root.findAll(
      (node) => typeof node.type !== "string" && node.props.onPress === onClose,
    )[0];
    await act(async () => backdrop?.props.onPress?.());

    expect(onClose).toHaveBeenCalled();
  });

  it("offers Excluir série only when editing a logged set", async () => {
    const { renderer } = await renderKeypad();
    expect(screenText(renderer)).not.toContain("Excluir série");

    const onDelete = jest.fn();
    await act(async () => {
      renderer.update(
        <NumericKeypadSheet
          visible
          initial={INITIAL}
          previous={null}
          onClose={jest.fn()}
          onConfirm={jest.fn()}
          onDelete={onDelete}
        />,
      );
    });
    await press(renderer, "Excluir série");

    expect(onDelete).toHaveBeenCalledTimes(1);
  });

  it("hides = ANTERIOR while editing a logged set", async () => {
    const { renderer } = await renderKeypad({ kg: 60, reps: 8, rir: null });
    await act(async () => {
      renderer.update(
        <NumericKeypadSheet
          visible
          initial={INITIAL}
          previous={{ kg: 60, reps: 8, rir: null }}
          onClose={jest.fn()}
          onConfirm={jest.fn()}
          onDelete={jest.fn()}
        />,
      );
    });

    expect(screenText(renderer)).not.toContain("= ANTERIOR");
  });

  it("leaves the save haptic to the caller", async () => {
    const setLogged = jest.spyOn(haptics, "setLogged");
    const tap = jest.spyOn(haptics, "tap");
    const { renderer } = await renderKeypad({ kg: 60, reps: 8, rir: null });

    await press(renderer, "= ANTERIOR60kg × 8Suba 2,5kg");
    await tapAll(renderer, ["RIR", "✓ confirmar série"]);

    expect(setLogged).not.toHaveBeenCalled();
    expect(tap).toHaveBeenCalledTimes(1);
  });
});
