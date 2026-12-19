import { useAuthStore } from "@features/auth/store";
import { useAuthHydrated } from "@features/auth/use-auth-hydrated";
import { usePendingWorkSync } from "@features/workout/hooks/use-pending-work-sync";
import { TabBar } from "@shared/tab-bar";
import { colors } from "@theme/colors";
import { Redirect, Tabs } from "expo-router";

export default function AppLayout() {
  const hasHydrated = useAuthHydrated();
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  if (!hasHydrated) return null;
  if (!isAuthenticated) return <Redirect href="/(auth)/welcome" />;
  return <AuthenticatedTabs />;
}

function AuthenticatedTabs() {
  usePendingWorkSync();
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
      <Tabs.Screen name="diet" options={{ href: null }} />
      <Tabs.Screen name="exercise-progress/[exerciseId]" options={{ href: null }} />
    </Tabs>
  );
}
