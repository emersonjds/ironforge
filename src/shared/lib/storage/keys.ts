export const STORAGE_KEYS = {
  auth: "auth",
  activeSession: "active-session",
  lastFinishedSession: "active-session:last-finished",
  sessionHistory: "session-history",
  onboarding: "onboarding",
  appSettings: "app-settings",
  coachAthleteRelations: "coach-athlete-relations",
  pendingInvite: "pending-invite",
  loadHistoryPrefix: "loadHistory",
  hasOpenedExerciseSheet: "has-opened-exercise-sheet",
} as const;

export const USER_SCOPED_KEYS: readonly string[] = [
  STORAGE_KEYS.auth,
  STORAGE_KEYS.activeSession,
  STORAGE_KEYS.lastFinishedSession,
  STORAGE_KEYS.sessionHistory,
  STORAGE_KEYS.coachAthleteRelations,
  STORAGE_KEYS.loadHistoryPrefix,
];

export const isUserScopedKey = (key: string): boolean =>
  USER_SCOPED_KEYS.some((scopedKey) => key === scopedKey || key.startsWith(`${scopedKey}:`));
