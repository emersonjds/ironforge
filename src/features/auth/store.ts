import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  type AuthTokens,
  clearTokens,
  getRefreshToken,
  getTokenGeneration,
  restoreTokens,
  saveTokens,
} from "@shared/lib/api/auth-token";
import { ApiError, setRefreshHandler, setUnauthorizedHandler } from "@shared/lib/api/client";
import { STORAGE_KEYS } from "@shared/lib/storage/keys";
import { purgeUserData } from "@shared/lib/storage/user-data";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { AthleteProfile, User } from "@/types/domain";
import {
  type AuthUser,
  fetchMe,
  type InviteRegistration,
  login,
  logout,
  refreshSession,
  registerWithInvite,
} from "./api";

/**
 * Durante a Fase A, o AuthState mantém tanto o User v2 quanto o AthleteProfile
 * para não quebrar telas que ainda lêem user.goal / user.unitSystem etc.
 * Na Fase B os hooks de perfil passarão a ler diretamente do athleteProfile.
 */
export type UserRole = "athlete" | "coach";

interface PersistedAuthState {
  user: User | null;
  role: UserRole | null;
  athleteProfile: AthleteProfile | null;
  isAuthenticated: boolean;
  hasCompletedOnboarding: boolean;
  dataOwnerId: string | null;
}

interface AuthState extends PersistedAuthState {
  signIn: (
    user: User,
    tokens: AuthTokens,
    athleteProfile?: AthleteProfile,
    role?: UserRole,
  ) => Promise<void>;
  signOut: () => Promise<void>;
  setUser: (user: User) => void;
  completeOnboarding: (patch: Partial<AthleteProfile>) => void;
  loginWithPassword: (email: string, password: string, role: UserRole) => Promise<void>;
  signUpWithInvite: (registration: InviteRegistration) => Promise<void>;
}

const SIGNED_OUT_STATE: Omit<PersistedAuthState, "dataOwnerId"> = {
  user: null,
  role: null,
  athleteProfile: null,
  isAuthenticated: false,
  hasCompletedOnboarding: false,
};

function toDomainUser(user: AuthUser): User {
  return {
    id: user.id,
    email: user.email,
    displayName: user.displayName,
    avatarUrl: user.avatarUrl,
    createdAt: user.createdAt,
  };
}

export class AlreadySignedInError extends Error {
  constructor() {
    super("Sign out before accepting an invite.");
    this.name = "AlreadySignedInError";
  }
}

const DEFAULT_ATHLETE_PROFILE: Omit<AthleteProfile, "userId" | "coachId"> = {
  goal: "hypertrophy",
  experienceLevel: "intermediate",
  unitSystem: "kg",
  bodyweightKg: null,
  restrictions: [],
  videoPerformerPref: "any",
  onboardingCompleted: false,
};

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      ...SIGNED_OUT_STATE,
      dataOwnerId: null,
      signIn: async (user, tokens, athleteProfile, role = "athlete") => {
        const profile: AthleteProfile = athleteProfile ?? {
          userId: user.id,
          coachId: null,
          ...DEFAULT_ATHLETE_PROFILE,
        };
        await saveTokens(tokens);
        if (get().dataOwnerId !== user.id) await purgeUserData();
        set({
          dataOwnerId: user.id,
          user,
          role,
          athleteProfile: profile,
          isAuthenticated: true,
          // coach não passa pelo onboarding de aluno
          hasCompletedOnboarding: role === "coach" ? true : profile.onboardingCompleted,
        });
      },
      signOut: async () => {
        const refreshToken = getRefreshToken();
        set({ dataOwnerId: null });
        await expireSession();
        await purgeUserData();
        if (refreshToken) await logout(refreshToken).catch(() => undefined);
      },
      setUser: (user) => set({ user }),
      completeOnboarding: (patch) =>
        set((state) => ({
          athleteProfile: state.athleteProfile
            ? { ...state.athleteProfile, ...patch, onboardingCompleted: true }
            : null,
          hasCompletedOnboarding: true,
        })),

      loginWithPassword: async (email, password, role) => {
        let response;
        try {
          response = await login(email, password);
        } catch (err) {
          if (err instanceof ApiError && err.status === 401) {
            throw new Error("E-mail ou senha inválidos.");
          }
          throw new Error("Não foi possível entrar agora. Verifique sua conexão.");
        }

        const { accessToken, refreshToken, user } = response;
        const domainUser = toDomainUser(user);
        // Backend real ainda não modela onboarding — um aluno que já loga com
        // credenciais reais já tem plano do personal, então não faz sentido
        // mandá-lo para o onboarding mobile.
        const athleteProfile: AthleteProfile | undefined =
          role === "athlete"
            ? {
                userId: user.id,
                coachId: user.coachId,
                ...DEFAULT_ATHLETE_PROFILE,
                onboardingCompleted: true,
              }
            : undefined;

        await get().signIn(domainUser, { accessToken, refreshToken }, athleteProfile, role);
      },

      signUpWithInvite: async (registration) => {
        if (get().isAuthenticated) throw new AlreadySignedInError();
        const { accessToken, refreshToken, user } = await registerWithInvite(registration);
        await get().signIn(
          toDomainUser(user),
          { accessToken, refreshToken },
          { userId: user.id, coachId: user.coachId, ...DEFAULT_ATHLETE_PROFILE },
          "athlete",
        );
      },
    }),
    {
      name: STORAGE_KEYS.auth,
      version: 2,
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({
        user,
        role,
        athleteProfile,
        isAuthenticated,
        hasCompletedOnboarding,
        dataOwnerId,
      }): PersistedAuthState => ({
        user,
        role,
        athleteProfile: athleteProfile && { ...athleteProfile, bodyweightKg: null },
        isAuthenticated,
        hasCompletedOnboarding,
        dataOwnerId,
      }),
      migrate: (persistedState, version) => {
        if (version !== 1) return { ...SIGNED_OUT_STATE, dataOwnerId: null };
        const state = persistedState as PersistedAuthState;
        if (state.athleteProfile?.coachId !== "coach-amanda") return state;
        return { ...state, athleteProfile: { ...state.athleteProfile, coachId: null } };
      },
      onRehydrateStorage: () => {
        const restoring = restoreTokens();
        return () => {
          useAuthStore.setState({});
          void restoring.then(resumeSession);
        };
      },
    },
  ),
);

async function expireSession(): Promise<void> {
  useAuthStore.setState(SIGNED_OUT_STATE);
  await clearTokens();
}

async function resumeSession(): Promise<void> {
  if (!useAuthStore.getState().isAuthenticated) return clearTokens();
  if (getRefreshToken()) return validateSession();
  await expireSession();
}

setUnauthorizedHandler(expireSession);
setRefreshHandler(async (refreshToken) => {
  const generation = getTokenGeneration();
  const tokens = await refreshSession(refreshToken);
  await saveTokens(tokens, generation);
  if (generation === getTokenGeneration()) return tokens;
  void logout(tokens.refreshToken).catch(() => undefined);
  throw new Error("Sessão encerrada durante a renovação.");
});

/**
 * Roda no boot quando há token persistido: confirma com a API que a sessão
 * ainda é válida e atualiza o usuário com a fonte de verdade do backend.
 * Token inválido derruba a sessão local (evita reabrir o app "logado" com
 * um usuário que a API não reconhece mais).
 */
export async function validateSession(): Promise<void> {
  if (!getRefreshToken()) return;

  try {
    const me = await fetchMe();
    useAuthStore.getState().setUser(toDomainUser(me));
    const { athleteProfile } = useAuthStore.getState();
    if (athleteProfile) {
      useAuthStore.setState({ athleteProfile: { ...athleteProfile, coachId: me.coachId } });
    }
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) await expireSession();
  }
}
