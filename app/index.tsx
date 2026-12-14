import { useAuthStore } from "@features/auth/store";
import { useAuthHydrated } from "@features/auth/use-auth-hydrated";
import { resolveRootRoute } from "@shared/lib/routing/resolve-root-route";
import { Redirect } from "expo-router";

export default function Index() {
  const hasHydrated = useAuthHydrated();
  const { isAuthenticated, hasCompletedOnboarding, role } = useAuthStore();
  if (!hasHydrated) return null;
  return <Redirect href={resolveRootRoute({ isAuthenticated, hasCompletedOnboarding, role })} />;
}
