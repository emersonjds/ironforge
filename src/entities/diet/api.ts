import { ApiError, apiRequest } from "@shared/lib/api/client";
import { z } from "zod";

const DietSchema = z.object({
  id: z.string(),
  athleteId: z.string(),
  coachId: z.string(),
  templateId: z.string().nullable(),
  name: z.string(),
  content: z.string(),
  version: z.number(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type Diet = z.infer<typeof DietSchema>;

/** 404 DIET_NOT_FOUND: the trainer has not assigned a diet yet. */
export async function fetchOwnDiet(): Promise<Diet | null> {
  try {
    const raw = await apiRequest<unknown>("/athletes/me/diet");
    return DietSchema.parse(raw);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
}
