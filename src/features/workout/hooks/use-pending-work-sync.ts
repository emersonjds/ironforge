import { useEffect } from "react";
import { AppState } from "react-native";
import { useActiveSessionStore } from "../store";

const syncPendingWork = () => void useActiveSessionStore.getState().syncPendingWork();

export function usePendingWorkSync(): void {
  useEffect(() => {
    let stopWaiting: (() => void) | undefined;
    if (useActiveSessionStore.persist.hasHydrated()) syncPendingWork();
    else stopWaiting = useActiveSessionStore.persist.onFinishHydration(syncPendingWork);
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") syncPendingWork();
    });
    return () => {
      stopWaiting?.();
      subscription.remove();
    };
  }, []);
}
