# Phase 1 stability audit — 2026-11-29

## Scope

This is a non-destructive first-pass audit of the supplied SONORA Nocturne project. The existing React/Vite client, Express API, SQLite database, media, routes, and provider adapters were retained. No database files or user uploads were removed or migrated.

## Repairs applied

- Changed the root test command to `node --test`, which allows Node's test runner to discover the `tests/*.test.js` files instead of treating `tests/` as a single file path.
- Changed root setup/build scripts to use npm's `--prefix` option, avoiding shell-specific `cd` command dependencies and using the checked-in lockfiles with `npm ci`.
- Added a root `typecheck` command for the frontend TypeScript check.
- Added an explicit `node:crypto` import for `uid()` in the SQLite data layer.
- Made upload catalog/ownership metadata writes transactional so a failed upload-row insert cannot leave an orphaned track.
- Made preference queue JSON parsing tolerant of an invalid legacy value and reject oversized serialized queue data rather than truncating it into malformed JSON.
- Ignored and removed the generated TypeScript build cache from the project archive.
- Changed the example Apple Music storefront from `us` to `ph` so it matches the project's documented Philippines default.
- Updated the README with the new setup, typecheck, build, and test commands.

## Verification performed

Environment: Node.js v22.16.0, npm 10.9.2.

- `node --check` on all server and test `.js`/`.mjs` files: passed.
- `node --test tests/providers.test.js`: 6 provider tests passed.
- Full `node --test`: API integration test could not start because server dependencies were not installed in this environment; provider tests passed.
- `tsc -b` in `client/`: blocked because `vite/client` is unavailable without the client dependencies.
- Dependency installation was attempted, but npm registry DNS lookup failed (`EAI_AGAIN registry.npmjs.org`). As a result, `npm run build`, `npm run typecheck`, and the complete API integration test could not be verified here.

## Remaining Phase 1 checks

These remain unverified and should be run on the user's Windows machine after `npm run setup` succeeds:

1. `npm run typecheck`
2. `npm run build`
3. `npm test`
4. Start with `npm start` and verify the app at `http://localhost:8787`.
5. Exercise login/signup, playback, search, queue, playlists, likes, history, upload visibility, and provider error handling in the browser.

## Known product limitations (not bugs in this pass)

- Apple Music integration is catalog metadata/search only until MusicKit authorization and subscriber playback are implemented and tested with valid credentials.
- Audius availability, gating, and rate limits depend on the upstream service.
- Spotify authorization and playback are not implemented.
- SQLite remains the active database; Supabase is not connected.
- Crossfade and licensed offline playback are not implemented.
- Production security hardening, comprehensive media scanning, account recovery, shared rate limiting, and deployment monitoring remain future work.

This report intentionally distinguishes static/provider checks that passed from integration/build checks that could not be run.
