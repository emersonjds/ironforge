import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { Redirect, Tabs } from "expo-router";
import { useAuthStore } from "@features/auth/store";
import AppLayout from "@app/(app)/_layout";

jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);

jest.mock("expo-router", () => {
  const Tabs = Object.assign(() => null, { Screen: () => null });
  return { Redirect: () => null, Tabs };
});

jest.mock("@shared/tab-bar", () => ({ TabBar: () => null }));

const renderLayout = async (): Promise<ReactTestRenderer> => {
  let renderer: ReactTestRenderer | undefined;
  await act(async () => {
    renderer = create(<AppLayout />);
  });
  if (!renderer) throw new Error("layout did not render");
  return renderer;
};

describe("AppLayout", () => {
  afterEach(() => jest.restoreAllMocks());

  it("renders nothing until the auth store is hydrated", async () => {
    jest.spyOn(useAuthStore.persist, "hasHydrated").mockReturnValue(false);
    useAuthStore.setState({ isAuthenticated: false });

    const renderer = await renderLayout();

    expect(renderer.root.findAllByType(Redirect)).toHaveLength(0);
    expect(renderer.root.findAllByType(Tabs)).toHaveLength(0);
  });

  it("redirects to welcome when hydrated and signed out", async () => {
    jest.spyOn(useAuthStore.persist, "hasHydrated").mockReturnValue(true);
    useAuthStore.setState({ isAuthenticated: false });

    const renderer = await renderLayout();

    expect(renderer.root.findByType(Redirect).props.href).toBe("/(auth)/welcome");
  });

  it("renders the tabs when hydrated and signed in", async () => {
    jest.spyOn(useAuthStore.persist, "hasHydrated").mockReturnValue(true);
    useAuthStore.setState({ isAuthenticated: true });

    const renderer = await renderLayout();

    expect(renderer.root.findAllByType(Tabs)).toHaveLength(1);
    expect(renderer.root.findAllByType(Redirect)).toHaveLength(0);
  });
});
