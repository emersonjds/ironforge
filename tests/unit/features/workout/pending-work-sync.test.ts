import { usePendingWorkSync } from "@features/workout/hooks/use-pending-work-sync";
import { useActiveSessionStore } from "@features/workout/store";
import { createElement } from "react";
import { AppState, type AppStateStatus } from "react-native";
import { act, create } from "react-test-renderer";

jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);

const Probe = () => {
  usePendingWorkSync();
  return null;
};

describe("usePendingWorkSync", () => {
  const sync = jest.fn().mockResolvedValue(true);
  let onAppStateChange: (state: AppStateStatus) => void = () => undefined;

  beforeEach(() => {
    sync.mockClear();
    useActiveSessionStore.setState({ syncPendingWork: sync });
    jest.spyOn(AppState, "addEventListener").mockImplementation((_type, handler) => {
      onAppStateChange = handler;
      return { remove: jest.fn() };
    });
  });

  afterEach(() => jest.restoreAllMocks());

  it("syncs at boot once hydrated and whenever the app returns to the foreground", async () => {
    jest.spyOn(useActiveSessionStore.persist, "hasHydrated").mockReturnValue(true);
    await act(async () => {
      create(createElement(Probe));
    });
    expect(sync).toHaveBeenCalledTimes(1);

    onAppStateChange("background");
    expect(sync).toHaveBeenCalledTimes(1);
    onAppStateChange("active");
    expect(sync).toHaveBeenCalledTimes(2);
  });

  it("waits for hydration before the boot sync", async () => {
    let finishHydration: () => void = () => undefined;
    jest.spyOn(useActiveSessionStore.persist, "hasHydrated").mockReturnValue(false);
    jest
      .spyOn(useActiveSessionStore.persist, "onFinishHydration")
      .mockImplementation((listener) => {
        finishHydration = () => listener(useActiveSessionStore.getState());
        return () => undefined;
      });
    await act(async () => {
      create(createElement(Probe));
    });
    expect(sync).not.toHaveBeenCalled();

    finishHydration();
    expect(sync).toHaveBeenCalledTimes(1);
  });
});
