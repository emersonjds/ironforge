export const pickPreviousSession = <
  Entry extends { setType: string; sessionId: string; performedAt: string },
>(
  entries: Entry[],
  excludeSessionId: string,
): Entry[] => {
  const working = entries.filter(
    (entry) => entry.setType === "working" && entry.sessionId !== excludeSessionId,
  );
  const latest = working.reduce<Entry | null>(
    (newest, entry) => (!newest || entry.performedAt > newest.performedAt ? entry : newest),
    null,
  );
  return latest ? working.filter((entry) => entry.sessionId === latest.sessionId) : [];
};
