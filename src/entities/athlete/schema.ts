import { z } from "zod";
import { ExperienceSchema, GoalSchema, UnitSystemSchema } from "@/types/enums";

export const GenderSchema = z.enum(["male", "female"]);
export type Gender = z.infer<typeof GenderSchema>;

export const AthleteProfileSchema = z.object({
  userId: z.string(),
  coachId: z.string().nullable(),
  goal: GoalSchema.default("hypertrophy"),
  experienceLevel: ExperienceSchema.default("intermediate"),
  unitSystem: UnitSystemSchema.default("kg"),
  bodyweightKg: z.number().min(0).nullable(),
  restrictions: z.array(z.string()).default([]),
  onboardingCompleted: z.boolean().default(false),
});
export type AthleteProfile = z.infer<typeof AthleteProfileSchema>;

export const OwnAthleteProfileSchema = AthleteProfileSchema.pick({
  goal: true,
  experienceLevel: true,
  unitSystem: true,
  onboardingCompleted: true,
}).extend({ gender: GenderSchema.nullable() });
export type OwnAthleteProfile = z.infer<typeof OwnAthleteProfileSchema>;

export type OwnPreferencesInput = { gender?: Gender };
