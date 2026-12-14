import { haptics } from "@lib/haptics";
import type { BottomTabBarProps } from "@react-navigation/bottom-tabs";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { TabBar } from "@/shared/tab-bar";
import { press } from "../../support/screen";

jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock("@lib/haptics", () => ({ haptics: { tap: jest.fn() } }));

const routes = [
  { key: "index-key", name: "index", params: undefined },
  { key: "hidden-key", name: "exercise", params: undefined },
  { key: "workouts-key", name: "workouts", params: { from: "tab" } },
];

const renderTabBar = async (
  defaultPrevented: boolean,
): Promise<{ renderer: ReactTestRenderer; navigate: jest.Mock }> => {
  const navigate = jest.fn();
  const navigation = { emit: jest.fn().mockReturnValue({ defaultPrevented }), navigate } as Partial<
    BottomTabBarProps["navigation"]
  >;
  const state = { index: 0, routes } as Partial<BottomTabBarProps["state"]>;
  const props = { state, navigation } as BottomTabBarProps;
  let renderer: ReactTestRenderer | undefined;
  await act(async () => {
    renderer = create(<TabBar {...props} />);
  });
  if (!renderer) throw new Error("tab bar did not render");
  return { renderer, navigate };
};

describe("TabBar", () => {
  afterEach(() => jest.clearAllMocks());

  it("renders only configured tabs and marks the focused one", async () => {
    const { renderer } = await renderTabBar(false);
    const stateOf = (label: string): unknown =>
      renderer.root.findAll((node) => node.props.accessibilityLabel === label)[0]?.props
        .accessibilityState;
    const tabLabels = renderer.root
      .findAll((node) => typeof node.props.onPress === "function")
      .map((node) => node.props.accessibilityLabel);
    expect(new Set(tabLabels)).toEqual(new Set(["Início", "Treinos"]));
    expect(stateOf("Início")).toEqual({ selected: true });
    expect(stateOf("Treinos")).toEqual({});
  });

  it("navigates to another tab with a haptic tap", async () => {
    const { renderer, navigate } = await renderTabBar(false);
    await press(renderer, "Treinos");
    expect(haptics.tap).toHaveBeenCalled();
    expect(navigate).toHaveBeenCalledWith("workouts", { from: "tab" });
  });

  it("stays put when pressing the focused tab", async () => {
    const { renderer, navigate } = await renderTabBar(false);
    await press(renderer, "Início");
    expect(navigate).not.toHaveBeenCalled();
  });

  it("respects a listener that prevents the tab press", async () => {
    const { renderer, navigate } = await renderTabBar(true);
    await press(renderer, "Treinos");
    expect(navigate).not.toHaveBeenCalled();
    expect(haptics.tap).not.toHaveBeenCalled();
  });
});
