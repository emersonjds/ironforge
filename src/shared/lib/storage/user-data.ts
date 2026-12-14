import AsyncStorage from "@react-native-async-storage/async-storage";
import { queryClient } from "@shared/lib/query/client";
import { isUserScopedKey, USER_SCOPED_KEYS } from "./keys";

const userStateResets: Array<() => void> = [];
const pendingSyncs: Array<() => Promise<boolean>> = [];
let purgeEpoch = 0;

export const onUserDataPurge = (reset: () => void): void => {
  userStateResets.push(reset);
};

export const onSignOutSync = (sync: () => Promise<boolean>): void => {
  pendingSyncs.push(sync);
};

export const getPurgeEpoch = (): number => purgeEpoch;

export async function syncUserData(): Promise<boolean> {
  const results = await Promise.all(pendingSyncs.map((sync) => sync().catch(() => false)));
  return results.every(Boolean);
}

export async function purgeUserData(): Promise<void> {
  purgeEpoch += 1;
  userStateResets.forEach((reset) => {
    try {
      reset();
    } catch {
      return;
    }
  });
  queryClient.clear();
  try {
    const keys = await AsyncStorage.getAllKeys();
    await Promise.allSettled(
      keys.filter(isUserScopedKey).map((key) => AsyncStorage.removeItem(key)),
    );
  } catch {
    await AsyncStorage.multiRemove([...USER_SCOPED_KEYS]).catch(() => undefined);
  }
}
