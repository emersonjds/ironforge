import type { AuthTokens } from "@shared/lib/api/auth-token";
import { apiRequest } from "@shared/lib/api/client";
import { z } from "zod";

export const AuthUserSchema = z.object({
  id: z.string(),
  email: z.string().email(),
  displayName: z.string(),
  avatarUrl: z.string().nullable(),
  coachId: z.string().nullable(),
  athleteId: z.string().nullable(),
  createdAt: z.string(),
});
export type AuthUser = z.infer<typeof AuthUserSchema>;

const LoginResponseSchema = z.object({
  accessToken: z.string(),
  refreshToken: z.string(),
  user: AuthUserSchema,
});
export type LoginResponse = z.infer<typeof LoginResponseSchema>;

export async function login(email: string, password: string): Promise<LoginResponse> {
  const raw = await apiRequest<unknown>("/auth/login", {
    method: "POST",
    body: { email, password },
  });
  return LoginResponseSchema.parse(raw);
}

export interface InviteRegistration {
  email: string;
  password: string;
  displayName: string;
  inviteToken: string;
}

export async function registerWithInvite(registration: InviteRegistration): Promise<LoginResponse> {
  const raw = await apiRequest<unknown>("/auth/register", {
    method: "POST",
    body: { ...registration, profile: "athlete" },
  });
  return LoginResponseSchema.parse(raw);
}

const TokenPairSchema = LoginResponseSchema.pick({ accessToken: true, refreshToken: true });

export const refreshSession = async (refreshToken: string): Promise<AuthTokens> => {
  const raw = await apiRequest<unknown>("/auth/refresh", {
    method: "POST",
    body: { refreshToken },
  });
  return TokenPairSchema.parse(raw);
};

export const logout = async (refreshToken: string): Promise<void> => {
  await apiRequest<void>("/auth/logout", { method: "POST", body: { refreshToken } });
};

export async function fetchMe(): Promise<AuthUser> {
  const raw = await apiRequest<unknown>("/auth/me");
  return AuthUserSchema.parse(raw);
}
