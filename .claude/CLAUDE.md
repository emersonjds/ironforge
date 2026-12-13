# ironforge-app

The student app of the IronForge platform (Expo, React Native, expo-router, NativeWind, Zustand, TanStack Query, React Hook Form + zod). Talks to `../ironforge-api` through its OpenAPI contract. The trainer uses only the web panel; this app has no coach area. Global rules in `~/.claude/CLAUDE.md` and platform rules in `../CLAUDE.md` apply; this file holds only the delta.

## Card flow (one card per session)

1. `santi issues move IRON-<n> --status "In Progress"`; branch `feat|fix|chore/IRON-<n>-<summary>` from an updated `developer`.
2. Spec: `architect` writes `docs/specs/cards/IRON-<n>.md`; `ux` adds the UX section for a new screen or flow.
3. Build: `mobile` implements with TDD; `designer` when tokens or shared components change. Render the first slice that draws a screen on the simulator before the rest.
4. Review: `qa` for auth, storage, deep links, health data or diffs over ~200 lines; `pixel` only with a new component or token, one platform at a time.
5. Gate, merge `--no-ff` to `developer`, push; card Done with what shipped, deviations and follow-ups.

## Architecture and rules

- FSD-lite: routes in `app/`, then `src/features -> src/entities -> src/shared`, imports only downward (`docs/10-frontend-architecture.md`).
- `docs/11-mobile-golden-rules.md` is binding: design tokens, accessibility, touch and interaction, FlashList for lists, kebab-case files.
- Tokens in SecureStore, never AsyncStorage; health data off the device or encrypted and wiped on logout; no dev login or dev flag in a production build.
- Every write has an offline answer (queue or explicit failure); the gym has bad signal.
- Dependencies only with `npx expo install`.

## Sources of truth

`docs/05-platform-vision.md` (why) · `docs/06-platform-spec.md` (what, P0/P1/P2) · `docs/07-data-model-v2.md` (canonical model) · `docs/02-design-spec.md` · `docs/10-frontend-architecture.md` · `docs/11-mobile-golden-rules.md` · `docs/specs/*`.

## Commands and gate

- `npm run start | ios | android | web` · `npm run typecheck` · `npm run lint` · `npm run test`
- Gate before merge: typecheck, lint, Jest with coverage at or above 90% on the four metrics (threshold locked in the Jest config), and the changed screen rendered on one simulator.
- Simulator and native builds run one at a time on this machine, never on a device the owner is using.

## Agents

`architect`, `mobile`, `designer` (opus) · `ux`, `pixel` (sonnet) · `qa` (opus). Product and training-domain votes come from `../ironforge-web/.claude/agents/` (`web-product`, `web-coach` from the parent session).
