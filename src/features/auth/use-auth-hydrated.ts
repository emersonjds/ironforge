import { useSyncExternalStore } from "react";
import { useAuthStore } from "./store";

export const useAuthHydrated = (): boolean =>
  useSyncExternalStore(useAuthStore.persist.onFinishHydration, useAuthStore.persist.hasHydrated);
