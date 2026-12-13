import { useSyncExternalStore } from "react";
import { Redirect, Tabs } from "expo-router";
import { useAuthStore } from "@features/auth/store";
import { TabBar } from "@shared/tab-bar";
import { colors } from "@theme/colors";

export default function AppLayout() {
  const hasHydrated = useSyncExternalStore(useAuthStore.persist.onFinishHydration, useAuthStore.persist.hasHydrated);
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  if (!hasHydrated) return null;
  if (!isAuthenticated) return <Redirect href="/(auth)/welcome" />;

  return (
    <Tabs
      tabBar={(props) => <TabBar {...props} />}
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: colors.bg.DEFAULT },
      }}
    >
      <Tabs.Screen name="index" />
      <Tabs.Screen name="workouts" />
      <Tabs.Screen name="progress" />
      <Tabs.Screen name="profile" />
      {/* rotas navegáveis fora da tab bar */}
      <Tabs.Screen name="history" options={{ href: null }} />
    </Tabs>
  );
}
