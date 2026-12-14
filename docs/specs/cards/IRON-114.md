# IRON-114 Load history survives a plan change

| Acceptance item                                    | Code                                                                                                                       | State               |
| -------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- | ------------------- |
| Plan swap never hides history                      | `load-history/store.ts` keyed `athleteId:exerciseId`; `reconcileActiveSession` read-only; purge only on sign-out (IRON-67) | existed, test added |
| "anterior" shows last session of same `exerciseId` | logger reads `getPreviousSessionEntries` (was echoing the current set)                                                     | built               |
| Suggested load prefilled from history              | logger keypad and button use `useSuggestNextSet` before the first set of the session                                       | built               |
| Prefill is editable                                | `NumericKeypadSheet` buffer, typed value logged                                                                            | existed, test added |
| Different `exerciseId` starts empty                | history keyed by `exerciseId`                                                                                              | existed, test added |
| Delete or edit a set updates history               | history entry id = set id; `deleteSet` invalidates, `editSet` rewrites                                                     | built               |
| API `/load-history` fallback when local empty      | no app hook yet; route exists in OpenAPI                                                                                   | follow-up           |
