// Re-export from canonical location in entities layer

export type {
  PreviousSet,
  ProgressionReason,
  ProgressionSuggestion,
} from "@entities/load-history/lib/progression";
export {
  loadStep,
  PROGRESSION_HINTS,
  progressionHint,
  suggestNextSet,
} from "@entities/load-history/lib/progression";
