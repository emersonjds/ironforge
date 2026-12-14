import { z } from "zod";

export const InviteTokenSchema = z.object({
  coachName: z.string(),
  coachAvatarUrl: z.string().nullable(),
  coachBio: z.string().nullable(),
  athleteEmail: z.string().email().nullable(),
  expiresAt: z.string().datetime(),
});
export type InviteToken = z.infer<typeof InviteTokenSchema>;
