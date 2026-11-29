# SONORA Nocturne update

## Visual refresh

- Introduced the **Nocturne** visual theme: deep aubergine and ink surfaces, soft orchid accents, quieter borders, and a more restrained card treatment.
- Updated sidebar navigation, search fields, cards, track rows, provider results, overlays, queue, settings, and the persistent player to match the new palette.
- Updated fresh-install accent defaults and the demo account's legacy default green accent while preserving explicitly customized accent colors.
- Changed the browser theme color and favicon to the new orchid identity.

## Interaction motion

- Added spring-like press feedback to buttons, navigation items, cards, genres, provider actions, and queue rows.
- Added subtle route, popover, suggestion, and selected-filter entrance transitions.
- Refined hover, focus-visible, selected, and player-control states.
- Kept `prefers-reduced-motion` support so animations are minimized for users who request reduced motion.

## Catalog reliability

- Added per-process pacing for Audius requests, in-flight request deduplication, and bounded HTTP 429 retries honoring `Retry-After` when supplied.
- Added an optional Audius artist-verification indicator to provider track results. Audius verification remains provider-reported and is not an independent guarantee of artist identity or recording rights.
- Apple Music remains disconnected until a valid `APPLE_MUSIC_DEVELOPER_TOKEN` is configured. No credentials are bundled.

## Validation performed

- `node --test tests/providers.test.js`: passed.
- Node syntax checks for server and test JavaScript: passed.
- TypeScript/TSX transpilation syntax checks: passed.
- CSS parser scan: passed with no parse errors.
- A full Vite build and full API integration suite were not run because npm dependencies were not available in the working environment; install with `npm run setup` before running `npm run build` and `npm test`.
