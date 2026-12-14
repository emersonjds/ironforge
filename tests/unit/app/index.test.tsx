import { useAuthStore } from "@features/auth/store";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { STORAGE_KEYS } from "@shared/lib/storage/keys";
import { Redirect } from "expo-router";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import Index from "../../../app/index";

jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);

jest.mock("expo-router", () => ({ Redirect: () => null }));

describe("Index", () => {
  afterEach(async () => {
    jest.restoreAllMocks();
    await AsyncStorage.clear();
  });

  it("waits for hydration before redirecting from the stored profile", async () => {
    const state = {
      user: null,
      role: "athlete",
      athleteProfile: null,
      isAuthenticated: false,
      hasCompletedOnboarding: false,
    };
    await AsyncStorage.setItem(STORAGE_KEYS.auth, JSON.stringify({ state, version: 1 }));
    useAuthStore.setState({ isAuthenticated: true, role: "athlete", hasCompletedOnboarding: true });
    const hasHydrated = jest.spyOn(useAuthStore.persist, "hasHydrated").mockReturnValue(false);
    let renderer: ReactTestRenderer | undefined;
    await act(async () => {
      renderer = create(<Index />);
    });
    if (!renderer) throw new Error("index did not render");
    expect(renderer.root.findAllByType(Redirect)).toHaveLength(0);

    hasHydrated.mockRestore();
    await act(async () => {
      await useAuthStore.persist.rehydrate();
    });

    expect(renderer.root.findByType(Redirect).props.href).toBe("/(auth)/welcome");
  });
});
