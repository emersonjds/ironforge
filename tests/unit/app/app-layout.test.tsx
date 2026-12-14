import AppLayout from "@app/(app)/_layout";
import { useAuthStore } from "@features/auth/store";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { STORAGE_KEYS } from "@shared/lib/storage/keys";
import { Redirect, Tabs } from "expo-router";
import * as SecureStore from "expo-secure-store";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { ATHLETE_ACCOUNT } from "../../msw/auth-handlers";

jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);

jest.mock("expo-router", () => {
  const Tabs = Object.assign(() => null, { Screen: () => null });
  return { Redirect: () => null, Tabs };
});

jest.mock("@shared/tab-bar", () => ({ TabBar: () => null }));

const storeSession = async (isAuthenticated: boolean): Promise<void> => {
  const state = {
    user: null,
    role: "athlete",
    athleteProfile: null,
    isAuthenticated,
    hasCompletedOnboarding: true,
  };
  await AsyncStorage.setItem(STORAGE_KEYS.auth, JSON.stringify({ state, version: 1 }));
  if (!isAuthenticated) return;
  await SecureStore.setItemAsync("ironforge.access-token", ATHLETE_ACCOUNT.accessToken);
  await SecureStore.setItemAsync("ironforge.refresh-token", ATHLETE_ACCOUNT.refreshToken);
};

const renderUnhydrated = async (): Promise<ReactTestRenderer> => {
  const hasHydrated = jest.spyOn(useAuthStore.persist, "hasHydrated").mockReturnValue(false);
  let renderer: ReactTestRenderer | undefined;
  await act(async () => {
    renderer = create(<AppLayout />);
  });
  if (!renderer) throw new Error("layout did not render");
  expect(renderer.root.findAllByType(Redirect)).toHaveLength(0);
  expect(renderer.root.findAllByType(Tabs)).toHaveLength(0);
  hasHydrated.mockRestore();
  return renderer;
};

const hydrate = () =>
  act(async () => {
    await useAuthStore.persist.rehydrate();
  });

describe("AppLayout", () => {
  afterEach(async () => {
    jest.restoreAllMocks();
    await AsyncStorage.clear();
  });

  it("renders nothing until hydrated, then redirects a signed-out profile to welcome", async () => {
    await storeSession(false);
    const renderer = await renderUnhydrated();

    await hydrate();

    expect(renderer.root.findByType(Redirect).props.href).toBe("/(auth)/welcome");
  });

  it("renders nothing until hydrated, then the tabs for a stored session", async () => {
    await storeSession(true);
    const renderer = await renderUnhydrated();

    await hydrate();

    expect(renderer.root.findAllByType(Tabs)).toHaveLength(1);
    expect(renderer.root.findAllByType(Redirect)).toHaveLength(0);
  });
});
