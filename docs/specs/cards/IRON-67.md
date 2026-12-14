# IRON-67: purge health data on sign-out

## Problem

Workout history, the last finished session, the active session, load history and the
athlete profile (with body weight) stayed in AsyncStorage after sign-out, readable by the
next student on a shared phone.

## Storage decision

- **Purge on sign-out and on account switch.** `purgeUserData` (`src/shared/lib/storage/user-data.ts`)
  resets in-memory stores through the `onUserDataPurge` registry, clears the query cache and
  removes every user-scoped key (`USER_SCOPED_KEYS` in `keys.ts`). Device keys (onboarding,
  app settings, first-open hints) stay. A sign-in by a different student purges first; the same
  student signing in again keeps the offline data.
- **A 401 expiry is not a sign-out.** It drops the session and tokens but keeps the data, so the
  same student re-authenticating finds the offline workouts intact.
- **Body weight is never persisted.** The auth and workout stores strip it in `partialize`;
  session history and the last finished session strip it on every write. Both persisted stores
  force one rewrite after hydration, so a pre-fix copy is replaced on the first launch.
- **Load history stays on the device** for the student who owns it: it prefills the logger
  offline. It is user-scoped and purged with the rest.
- **Encryption at rest is deferred to IRON-13.** Until then the rule is: off the device after
  sign-out, and no body weight on disk.
- Failures never block sign-out: a throwing reset is skipped, a failing `removeItem` leaves only
  that key, and an unreadable key list falls back to `multiRemove` of the static user keys.

## Unsynced guard

`signOutWithSyncGuard` (`src/features/auth/sign-out-guard.ts`) runs before every sign-out from
the profile and coach guidance screens.

1. `syncUserData` calls each sync registered with `onSignOutSync`. The workout store registers
   `syncPendingWork`, so auth never imports workout.
2. `syncPendingWork` retries once: unsynced sets of the active session, then every entry of
   `pendingFinishes` (finished sessions whose sets or finish call did not reach the API), with
   the session id pinned to the finished session.
3. Everything synced (no active session left unsynced, `pendingFinishes` empty): sign out.
4. Otherwise an Alert: "Treinos não sincronizados" / "Você tem treinos que ainda não foram
   enviados. Se sair agora, eles serão apagados deste aparelho." with "Cancelar" (keeps the
   session) and "Sair mesmo assim" (signs out and purges).

An active session counts as synced when the API knows it (`syncedAt` set) and all its sets are
synced; the server keeps it open and `reconcileActiveSession` resumes it on the next sign-in.

While the sync runs, `useSignOutWithSyncGuard` exposes `syncing`: the "Sair da conta" button
shows a spinner and is disabled.

## Pending finish retry rules

- **Server session id.** Each `pendingFinishes` entry stores `serverSessionId` (null while
  unknown). It is set at `endSession` when the start already resolved, or later when the original
  `startSessionRequest` resolves after the workout ended. On retry with a null id, the store waits
  for the original start, then calls `startSessionRequest` with the original payload
  (`assignedPlanId`, `planDayId`, `startedAt`) and stores the returned id; then sets, then finish.
- **Set marking.** A set confirmed by the API is marked synced (and `createdOnServer`) both in the
  active session and inside any pending finish with the same set id.
- **Edit during a request (IRON-159).** When the POST or PATCH answers, `createdOnServer` turns
  true, but `syncedAt` is set only if `editedAt` still matches the value sent; otherwise the set
  stays unsynced and the current values go out as a PATCH right away.
- **409.** `SET_ALREADY_EXISTS` on POST counts as synced; if the set was edited, the edit is sent
  with PATCH right after.
- **POST vs PATCH.** Each set tracks `createdOnServer` (false when logged locally, true when the
  API confirmed it or the session was adopted from the server). A set never created is POSTed even
  after an edit; an edited set whose PATCH answers 404 falls back to POST.
- **Single flight.** `syncPendingWork` shares one in-flight promise; concurrent callers await it.
- **Triggers.** Sign-out guard; authenticated boot once the workout store hydrated; and every
  return of the app to the foreground (`AppState` "active"). The app has no NetInfo dependency, so
  there is no connectivity trigger; foreground is the proxy.

## Accepted data loss: account switch

When a different student signs in on the same device, `signIn` purges the previous owner's data,
including any `pendingFinishes` still unsynced. Accepted: the new student's tokens cannot upload
another student's workouts, and keeping them on disk would leave the previous student's health
data readable by the new one. The previous student was warned by the sign-out guard before
choosing "Sair mesmo assim"; the only unwarned path is a 401 expiry followed by a different login.

## Purge epoch

`purgeUserData` increments an epoch before resetting anything. Writers that await before
writing (`persistLastFinishedSession`, `updateLastFinishedSessionNotes`,
`persistSessionToHistory`, load-history `upsert`/`invalidate`) capture the epoch first and skip
`setItem` if it changed, so a write that resumes after a purge cannot restore the previous
student's data.

## Tests

`tests/unit/features/auth/purge-user-data.test.ts`, `tests/unit/features/auth/sign-out-guard.test.ts`,
`tests/unit/features/workout/store.test.ts` (pending finish retry),
`tests/unit/features/workout/pending-work-sync.test.ts`.
