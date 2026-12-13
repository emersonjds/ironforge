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

## Purge epoch

`purgeUserData` increments an epoch before resetting anything. Writers that await before
writing (`persistLastFinishedSession`, `updateLastFinishedSessionNotes`,
`persistSessionToHistory`, load-history `upsert`/`invalidate`) capture the epoch first and skip
`setItem` if it changed, so a write that resumes after a purge cannot restore the previous
student's data.

## Tests

`tests/unit/features/auth/purge-user-data.test.ts`, `tests/unit/features/auth/sign-out-guard.test.ts`.
