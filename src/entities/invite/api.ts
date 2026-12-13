import { apiRequest } from "@shared/lib/api/client";
import { InviteTokenSchema } from "./schema";

export async function fetchInvitePreview(token: string) {
  const raw = await apiRequest<unknown>(`/invites/${encodeURIComponent(token)}`);
  return InviteTokenSchema.parse(raw);
}
