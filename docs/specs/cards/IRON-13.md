# IRON-13: offline queue for set logging

- **Queue:** sets persist in the zustand AsyncStorage store with `syncedAt: null` until the api confirms (existed); closing the app keeps them (existed, `pendingFinishes` included).
- **Idempotency:** the client set `id` goes in the POST, a retry answers 409 and counts as synced (existed, IRON-159).
- **Retry:** on hydration and app foreground (`use-pending-work-sync.ts`, existed) and after every set the api accepts (built). No netinfo: not installed, foreground plus next success covers it.
- **Order:** `syncPendingWork` replays pending finishes then the active session, set by set, oldest first, stopping at the first failure (built; was parallel).
- **Local wins:** a set edited offline answers 409 on POST and is then PATCHed with the local values (existed, covered by a test now).
- **Delete:** a set already created on the server becomes a persisted tombstone (`deletedAt`, `syncedAt: null`), hidden from the logger, counts, load history and summary; the ordered pass sends its DELETE, and success or 404 removes it, any other failure keeps it and stops the pass.
- **Delete before the server saw it:** the set is removed at once and its pending POST is never sent; a POST already in flight sends the DELETE when it answers.
- **Delete notice:** tombstones count in "N séries aguardando conexão" until the DELETE lands.
- **Indicator:** the logger header shows "N séries aguardando conexão" while sets are unsynced, no modal, never blocking (built). It also shows during an in-flight request on good signal.
- **Tests:** `tests/unit/features/workout/store.test.ts` (pending finish retry), `tests/unit/features/workout/workout-logger-screen.test.tsx`.
