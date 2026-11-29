# SONORA

An original music player and library, with a React/Vite/TypeScript frontend and an Express + SQLite backend. Its signature Nocturne theme uses deep aubergine surfaces, soft orchid accents, and spring-like interaction feedback. It includes 39 locally synthesized demo tracks, live Audius discovery and streaming for accessible tracks, provider artwork, accounts, a queue, playlists, search, recommendations, uploads, and listening history.

## Run

Requires Node.js 20+ and npm. From this directory:

```sh
npm run setup
npm run build
npm run typecheck
npm test
npm start
```

Open http://localhost:8787. The built frontend and API share the same origin. The demo login is **demo@sonora.app** / **sonora123**. Playback can start without an account; a login is needed to persist likes, playlists, uploads and history. Do not use the demo account for sensitive data or on a public deployment.

For development, run `npm run dev` in one terminal (API on 8787), and `npm run dev -- --host 0.0.0.0` inside `client/` in another (Vite on 5173, proxying API and media to the backend). Run `npm test` for the Node test suite, `npm run typecheck` for the frontend TypeScript check, and `npm run build` for the production build. The Vite build directory is generated and must be rebuilt after installation.

## Features and limitations

- Playback uses a persistent HTML5 Audio element; route changes do not interrupt it. Queue, position, volume and transport modes are saved **in the browser**; browser autoplay restrictions mean playback resumes paused after a page reload. Add to queue through a song's ⋯ menu, or open the queue using the player icon. Drag items to reorder on desktop. Repeat has off/all/one modes. Keyboard shortcuts are listed in Settings.
- Tap the current track artwork or title to open the animated Now Playing view. Timed accompanying text follows the current playback position, can be scrolled manually and tapped to seek; no text is invented for songs without authorized lyrics.
- History records elapsed listening time on a track change or page exit (subject to browser lifecycle/network restrictions); stats are based on recorded history rather than a third-party service. Timed lyrics are available on selected original instrumental demos as accompanying text; they are not sung. The Web Audio visualizer is activated when the queue opens.
- The included recordings are original synthesized tracks; no Spotify content is scraped. Upload only material you own or are licensed to distribute. **Uploads are private by default**, and byte-range playback is restricted to the owner unless explicitly made public from Your Uploads. Local catalog and playlist routes filter private uploads for other users; search and discovery omit uploads. File signature checks are basic, not malware scanning or full media validation. Audius searches and trending use its official public API, with paced requests, shared in-flight request deduplication, short caching, and bounded 429 retries; eligible tracks stream via its documented stream endpoint; gated tracks are not bypassed. Provider availability, rights and availability can change. Audius song IDs are retained in local playlists and likes; individual streams may stop working if the upstream provider revokes access.
- Crossfade is **not implemented**. The sleep timer runs while the app is open. Similar artists use genre overlap; similar songs and recommendations use catalog metadata and listening history. There is no collaborative recommendation model.
- Apple Music catalog search is implemented behind a server-side developer token, but has not been tested without credentials. Subscriber MusicKit authorization and playback are not yet implemented. Spotify account integration and playback are not implemented. No full-length Apple or Spotify playback is claimed.
- Data and authentication are local SQLite, not Supabase/Postgres. Supabase environment variable names are reserved but setting them does not activate an integration. See `server/supabase/README.md` for the migration boundary and requirements.
- This is a functional development app, **not hardened for production deployment**. Passwords are salted and hashed; sessions use random tokens with hashed database storage. Before deploying publicly, remove the seeded demo account, enforce HTTPS, replace the in-memory auth throttle with shared rate limiting, add comprehensive CSRF protection and security headers, audit authorization, implement robust media validation/scanning and storage controls, and review data retention and rights. Back up the SQLite database and uploaded files together. The SPA uses an HttpOnly same-origin session cookie rather than storing session tokens in localStorage; existing bearer API clients remain supported. Browser XSS, upload validation, account recovery, and deployment security still require review.

## Data and configuration

The SQLite database and generated secret are stored under `data/`, uploads under `media/uploads/`, and bundled demos under `media/audio/`. Configuration is in `.env.example`; settings can be supplied as environment variables or a root `.env`. Use `SONORA_DATA_DIR` and `SONORA_UPLOAD_DIR` to put mutable data on persistent storage. `npm run seed` is idempotent; `npm run seed -- --force` refreshes demo metadata without clearing users' libraries. The original synthesizer is available as `npm run generate:audio` and generates WAV files, which are much larger than the bundled compressed MP3s. If replacing the bundled MP3s, update the seed metadata accordingly.

Additional integration notes: `server/supabase/README.md` and `docs/ARCHITECTURE.md`.

## Music providers

Search queries local, Audius and configured Apple catalog sources concurrently with category and provider filters, optional pagination and a storefront selector. Home includes Audius trending; Discover includes provider genre trends. Audius tracks marked as streamable and not gated can be played or queued, and signed-in users can add them to playlists. An optional `AUDIUS_API_KEY` may increase provider rate limits. A failed provider does not prevent local search or playback. Audius hosts its own user-uploaded content; SONORA cannot independently verify the rights or authenticity of every submission.

Set `APPLE_MUSIC_DEVELOPER_TOKEN` and optionally `APPLE_MUSIC_STOREFRONT` for catalog-only search. Select the storefront in Search (Philippines is the default). The token must be a valid ES256 developer JWT created with an Apple Developer Program MusicKit key. Apple Music subscriber playback, MusicKit JS authorization, personalized Apple libraries, Apple charts, and Spotify integration are **not implemented**. Setting these variables does not enable them. Configuration, development status and official references are described in `docs/PROVIDERS.md`.

The catalog adapter can add provider metadata to SQLite when a listener selects a track, without deleting existing data. SQLite stores a provider-prefixed track ID and source. Existing demo tracks and user playlists are retained.

Search investigation and live provider-query observations: `docs/CATALOG-TESTS.md`. Unconfigured or unreachable providers are shown as such; result counts and artist names do not imply official recordings or identities.
