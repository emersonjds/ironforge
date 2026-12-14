import { act, type ReactTestInstance, type ReactTestRenderer } from "react-test-renderer";

export const textOf = (node: ReactTestInstance | string): string =>
  typeof node === "string" ? node : node.children.map(textOf).join("");

export const screenText = (renderer: ReactTestRenderer): string => textOf(renderer.root);

const findPressable = (
  renderer: ReactTestRenderer,
  labelOrText: string,
): ReactTestInstance | undefined =>
  renderer.root.findAll(
    (node) =>
      typeof node.type !== "string" &&
      typeof node.props.onPress === "function" &&
      (node.props.accessibilityLabel === labelOrText || textOf(node).trim() === labelOrText),
  )[0];

export const hasPressable = (renderer: ReactTestRenderer, labelOrText: string): boolean =>
  findPressable(renderer, labelOrText) !== undefined;

export const isDisabled = (renderer: ReactTestRenderer, labelOrText: string): boolean =>
  findPressable(renderer, labelOrText)?.props.disabled === true;

export const press = async (renderer: ReactTestRenderer, labelOrText: string): Promise<void> => {
  const target = findPressable(renderer, labelOrText);
  const onPress = target?.props.onPress;
  if (!onPress) throw new Error(`nothing to press with "${labelOrText}"`);
  await act(async () => {
    await onPress();
  });
};

export const typeText = async (renderer: ReactTestRenderer, text: string): Promise<void> => {
  const onChangeText = renderer.root.findAll(
    (node) => typeof node.props.onChangeText === "function",
  )[0]?.props.onChangeText;
  if (typeof onChangeText !== "function") throw new Error("nothing to type into");
  await act(async () => {
    onChangeText(text);
  });
};

export const pressWithoutWaiting = async (
  renderer: ReactTestRenderer,
  labelOrText: string,
): Promise<void> => {
  const onPress = findPressable(renderer, labelOrText)?.props.onPress;
  if (!onPress) throw new Error(`nothing to press with "${labelOrText}"`);
  await act(async () => {
    void onPress();
  });
};
