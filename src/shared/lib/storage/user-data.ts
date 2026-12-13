import AsyncStorage from "@react-native-async-storage/async-storage";
import { queryClient } from "@shared/lib/query/client";
import { isUserScopedKey } from "./keys";

const userStateResets: Array<() => void> = [];

export const onUserDataPurge = (reset: () => void): void => {
  userStateResets.push(reset);
};

export async function purgeUserData(): Promise<void> {
  userStateResets.forEach((reset) => reset());
  queryClient.clear();
  const keys = await AsyncStorage.getAllKeys().catch((): readonly string[] => []);
  await Promise.allSettled(keys.filter(isUserScopedKey).map((key) => AsyncStorage.removeItem(key)));
}
