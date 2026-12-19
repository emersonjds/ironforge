export type { PersonalRecordEntry, RemoteLoadHistoryEntry, WeekSummary } from "./api";
export { fetchLoadHistory, fetchLoadHistorySummary, fetchPersonalRecords } from "./api";
export { useExerciseEvolution } from "./hooks/use-exercise-evolution";
export { useLoadHistorySummary } from "./hooks/use-load-history-summary";
export { usePersonalRecords } from "./hooks/use-personal-records";
export { useRemoteLoadHistory } from "./hooks/use-remote-load-history";
export type { SetSuggestionWithNote } from "./hooks/use-suggest-next-set";
export { useSuggestNextSet } from "./hooks/use-suggest-next-set";
export type { ExerciseEvolutionPoint } from "./lib/exercise-evolution";
export { buildExerciseEvolution } from "./lib/exercise-evolution";
export { pickHeaviestRecord } from "./lib/pick-heaviest-record";
export type {
  PreviousSet,
  ProgressionReason,
  ProgressionSuggestion,
} from "./lib/progression";
export { loadStep, PROGRESSION_HINTS, progressionHint, suggestNextSet } from "./lib/progression";
export { activeWeeksCount, averageWeeklyVolume } from "./lib/summary-stats";
export type { AdaptationLog, LoadHistoryEntry } from "./schema";
export { AdaptationLogSchema, LoadHistoryEntrySchema, withoutDeleted } from "./schema";
export { useLoadHistoryStore } from "./store";
