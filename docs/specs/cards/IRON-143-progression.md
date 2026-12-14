# IRON-143 Double progression rule (domain vote)

Sources: `entities/load-history/lib/progression.ts`, `hooks/use-suggest-next-set.ts`, `entities/plan/schema.ts`. Card text not read (no santi access).

## 1. Rule and hint copy (pt-BR, max 6 words)

Inputs: last session sets of `exerciseId`, `repRangeMin/Max`, `targetRir`, exercise `equipment` + pattern, `WeekConfig.volumeMultiplier`.
Working = `setType working` only (warmup, backoff, dropset, myorep excluded). Compare sets at the heaviest working load. RIR `null` = ignored.

| First match                                                                                                                                                                                                                 | Condition                                   | Load                | Reps               | Hint                          |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- | ------------------- | ------------------ | ----------------------------- |
| first_time                                                                                                                                                                                                                  | no working history                          | none, student types | min                | Primeira vez: ache sua carga  |
| deload_week                                                                                                                                                                                                                 | `volumeMultiplier < 1`                      | hold                | hold               | Semana leve: mantenha a carga |
| decrease                                                                                                                                                                                                                    | over half of sets reps < min                | -1 step             | min                | -2,5 kg: reps abaixo da faixa |
| increase_weight                                                                                                                                                                                                             | all reps >= max, every logged rir >= target | +1 step             | min                | +2,5 kg: você fechou a faixa  |
| hold_hard                                                                                                                                                                                                                   | any logged rir < target                     | hold                | lowest reps        | Mantenha: ainda está pesado   |
| increase_reps                                                                                                                                                                                                               | otherwise                                   | hold                | min(lowest+1, max) | Mesma carga, tente +1 rep     |
| Bodyweight/band at top of range: no load change, hint "Faixa fechada: fale com seu treinador".                                                                                                                              |
| Step kg (weight is multipleOf 0.5): barbell, smith, machine, cable 2.5; dumbbell 2; kettlebell 4; unknown 2.5. Lower body (squat, hinge, lunge) with barbell, smith, machine: 5. Stale return (>14 days) stays in the hook. |
| Not a CRN or physician item. Pain or injury is a physician call: no hint touches it.                                                                                                                                        |

## 2. One-tap confirm

Logs suggested load and suggested reps, rir `null`, setType working. Why: the hint is the prescription and the student edits only deviations. first_time has no load, so one tap stays off until a load is typed.

## 3. Diff vs current code

| Item                                                     | Current                                                    | Verdict                               |
| -------------------------------------------------------- | ---------------------------------------------------------- | ------------------------------------- |
| first_time; top of range + rir >= target                 | same                                                       | keep                                  |
| set filter                                               | `reps > 0`; hook takes last 4 entries, any setType/session | change: working, last session         |
| null RIR                                                 | counts as 0, blocks increase after one-tap                 | change: ignored                       |
| step                                                     | upper 2.5 / lower 5 by pattern                             | change: equipment table               |
| increase_reps gate / reps basis                          | last set rir >= 1 / last set reps                          | change: no rir < target / lowest reps |
| decrease, deload week                                    | none (`deload` reason unused)                              | change: add                           |
| hook pre-check `rir < target && reps >= max` -> increase | inverted (harder than target raises load)                  | change: delete                        |
| stale return; `note` strings                             | in hook                                                    | keep logic; strings change to hints   |

## 4. Tests (range 8-12, target rir 2, 3 sets, barbell upper unless noted)

| #   | History in                             | Out                     |
| --- | -------------------------------------- | ----------------------- |
| 1   | none                                   | first_time, no load, 8  |
| 2   | 100x12,12,12 rir 2,2,3                 | increase_weight 102.5x8 |
| 3   | 100x12,12,12 rir null                  | increase_weight 102.5x8 |
| 4   | 100x12,12,12 rir 2,1,2                 | hold_hard 100x12        |
| 5   | 100x12,12,11                           | increase_reps 100x12    |
| 6   | 100x10,9,9 rir 2,2,0                   | hold_hard 100x9         |
| 7   | 100x7,7,8                              | decrease 97.5x8         |
| 8   | warmup 60x12 + working 100x12,12,12    | increase_weight 102.5x8 |
| 9   | working 100x10,10,10 + dropset 70x15   | increase_reps 100x11    |
| 10  | dumbbell 20x12,12,12                   | increase_weight 22x8    |
| 11  | squat 140x12,12,12                     | increase_weight 145x8   |
| 12  | 100x12,12,12 with volumeMultiplier 0.6 | deload_week 100x12      |
