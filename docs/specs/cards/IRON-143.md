# IRON-143 One-tap set logging with progression hint (UX)

Rule and hint strings: `IRON-143-progression.md` (do not restate). Baseline: Hevy/Strong need tap-per-field then check; MFIT Personal and Trainerize log via form. We: prefilled one tap. Better: hint comes from a coach-set rep range plus RIR, not just "last time".

## Decisions

- One-tap control = the existing bottom primary button, now logging directly (no keypad). Label `✓ REGISTRAR SÉRIE n` plus `60kg×10` suffix stays (already shows prefill). The row is NOT the confirm control: avoids mis-taps while scrolling.
- Tap on the active row, or long press on the button = open `NumericKeypadSheet` prefilled (edit load/reps/rir). Stepper cut (keypad covers it; no new component).
- Undo = tap a done row to edit (reuses keypad + `editSet`; sheet has "Excluir série" via `deleteSet`). No snackbar (cut: new component, covers the CTA, timer bar already there).
- Hint = one text line under the "anterior" header row, above set rows (the existing "Sessão:" strip slot). Hides: during rest timer? No, stays; hides when all sets done or after first set logged in this exercise. Never blocks: not tappable, no modal.
- New visual component: none. Reuses SetRow, button, keypad, RestTimerBar, `haptics.setLogged`.

## Flow

1. Open exercise: hint line + active row prefilled (`prefill` already computed in `workout-logger-screen.tsx`; replace `useSuggestNextSet` rule per progression spec).
2. Tap REGISTRAR: `logSet` with prefill kg/reps, rir `null`, working; `haptics.setLogged()`; PR check unchanged; row turns done; `timer.start(restSeconds)` (superset: only after second exercise, as today).
3. Deviated? Tap active row first (or long press button), edit in keypad, confirm (same handler). Tap done row to fix/delete.
4. Rest -> next set; last set: existing "Exercício concluído" footer.

- Active row now shows prefill kg and reps in the cells (today "—"/range), so one tap is visible before it happens.

## States

| State                          | Behavior                                                                                                                               |
| ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------- |
| Loading history                | button shows range (`8-12`), tap opens keypad (no blind log)                                                                           |
| First time / no load           | button label `DEFINIR CARGA`, tap opens keypad; hint `Primeira vez: ache sua carga`                                                    |
| Deload                         | hint `Semana leve: mantenha a carga`; prefill = last, one tap works                                                                    |
| Bodyweight/band                | no kg; row shows reps only; top-of-range hint `Faixa fechada: fale com seu treinador`                                                  |
| Offline                        | log is local first (queue as IRON-13); hint from local history; pending notice unchanged `n séries aguardando conexão`; no error toast |
| Remote history fails, no local | treated as first time                                                                                                                  |
| All sets done                  | button replaced by footer (existing); hint hidden; done rows still tappable to edit                                                    |
| Superset                       | each tap logs its own exercise; timer only after second; hint per exercise                                                             |
| Double tap                     | button disabled until `logSet` returns (no duplicate set)                                                                              |
| Log fails                      | set stays local, pending notice; never lose the tap                                                                                    |

## Copy pt-BR

| Where             | Text                                                                                                                                       |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Hints             | per progression spec s.1 (6 strings + band)                                                                                                |
| Button            | `✓ REGISTRAR SÉRIE {n}` ; first time `DEFINIR CARGA`                                                                                       |
| Button a11y label | `Registrar série {n}: {kg} quilos, {reps} repetições` ; no load: `Definir carga da série {n}`                                              |
| Button a11y hint  | `Toque duas vezes para registrar. Mantenha pressionado para editar.`                                                                       |
| Row a11y label    | active: `Série {n}, prevista {kg} quilos, {reps} repetições, editar`; done: `Série {n} registrada, {kg} quilos, {reps} repetições, editar` |
| Delete in sheet   | `Excluir série` ; confirm `Excluir a série {n}?` / `Excluir` / `Cancelar`                                                                  |

## Accessibility

- Button h-16, rows h-14: all above 44 pt. Role `button` on both.
- VoiceOver/TalkBack custom actions on active row: `Registrar como previsto`, `Editar carga e reps`; on done row: `Editar`, `Excluir`.
- Hint line `accessibilityRole="text"`, `accessibilityLiveRegion="polite"` on change of exercise only.
- Haptic: light on confirm (`haptics.setLogged`), PR haptic unchanged. Reduce motion respected by existing ring animation.

## Cut

Stepper, snackbar/undo timer, swipe-to-log, per-set rir quick pick (rir stays `null` on one tap; keypad can set it), auto-weight change by hint (hint informs, prefill applies it), hint history chart.

## Acceptance

- With history for the exercise, one tap on REGISTRAR creates a set at prefill kg/reps, rir null, setType working; zero keypad opens.
- Without history or load, tap opens keypad and logs nothing.
- Long press on button and tap on active row open keypad with prefill; confirm logs the edited values.
- Tap on a done row opens keypad in edit mode; save calls `editSet`; `Excluir série` calls `deleteSet` after confirm.
- Each confirm fires `haptics.setLogged` once and starts rest timer with `restSeconds` (superset: only second exercise).
- Rapid double tap logs one set.
- Hint text matches progression spec for the 12 cases; hidden after first set logged and when all sets done.
- Offline: set appears done instantly, pending count increments, no error shown.
- Button and rows expose the a11y labels above; custom actions present.
- Coverage stays >= 90% on four metrics; typecheck and lint clean.
