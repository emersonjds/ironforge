import { useEffect, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { STORAGE_KEYS } from "@lib/storage/keys";
import { getPurgeEpoch } from "@lib/storage/user-data";
import { SessionWithSetsSchema, type SessionWithSets } from "@entities/session";
import { withoutDeleted } from "@entities/load-history";
import { persistSessionToHistory } from "./use-session-history";

export type StoredSession = SessionWithSets;

const LAST_SESSION_KEY = STORAGE_KEYS.lastFinishedSession;

/**
 * Valida no limite do storage com o schema v2 e descarta sets soft-deleted.
 * Retorna null se o JSON estiver corrompido ou fora do schema.
 */
export function parseStoredSession(raw: string): StoredSession | null {
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return null;
  }
  const result = SessionWithSetsSchema.safeParse(json);
  if (!result.success) return null;
  return { ...result.data, sets: withoutDeleted(result.data.sets) };
}

export async function persistLastFinishedSession(finished: StoredSession): Promise<void> {
  const epoch = getPurgeEpoch();
  const session: StoredSession = { ...finished, bodyweightKg: null };
  await AsyncStorage.setItem(LAST_SESSION_KEY, JSON.stringify(session));
  await persistSessionToHistory(session, epoch);
}

/** Atualiza o comentário (notes) da última sessão concluída, no storage e no histórico. */
export async function updateLastFinishedSessionNotes(notes: string): Promise<void> {
  const epoch = getPurgeEpoch();
  const raw = await AsyncStorage.getItem(LAST_SESSION_KEY);
  if (!raw || epoch !== getPurgeEpoch()) return;
  const session = parseStoredSession(raw);
  if (!session) return;
  const updated: StoredSession = { ...session, bodyweightKg: null, notes: notes.trim() || null };
  await AsyncStorage.setItem(LAST_SESSION_KEY, JSON.stringify(updated));
  await persistSessionToHistory(updated, epoch);
}

export function useLastFinishedSession(): StoredSession | null {
  const [session, setSession] = useState<StoredSession | null>(null);

  useEffect(() => {
    let cancelled = false;
    AsyncStorage.getItem(LAST_SESSION_KEY).then((raw) => {
      if (cancelled || !raw) return;
      setSession(parseStoredSession(raw));
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return session;
}
