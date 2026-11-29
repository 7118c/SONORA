# Upgrade plan and inspection (non-destructive)

Existing system: React/Vite SPA with a single persistent HTMLAudioElement, Express API, SQLite, generated music, PBKDF2-backed sessions and user playlists. Local audio, lyrics, history and queue already exist. Client pages/components are currently concentrated in `main.tsx`. Upload metadata/catalog and static file serving are separate; static uploads were previously world-readable. Existing external providers and licensed full-song playback are not implemented.

1. Keep the current app, database and player. Make now-playing artwork/title open an accessible animated lyrics view, with follow/scroll behavior and an explicit unavailable state.
2. Add a provider adapter and normalized read API. Integrate Audius read-only search/trending/stream according to its API and present provider errors and gating honestly. Add server-configured Apple catalog search support without presenting it as subscriber playback; keep Spotify disabled until credentials and authorized playback are implemented. Preserve upstream attribution and IDs.
3. Allow selected accessible Audius tracks to be resolved server-side and added to existing database-backed playlists/likes, maintaining provider identity; never accept arbitrary client stream URLs.
4. Debounce/cachе provider search, render real provider artwork and clearly distinguish streamability. Keep local search and discovery available when a provider fails.
5. Secure upload byte delivery by default and remove browser localStorage session tokens, while preserving existing sessions and database. Add same-origin CSRF defenses and verify limits/authorization. Make explicitly public uploads configurable.
6. Run build, existing API tests, provider adapter tests, and browser checks; document limitations, missing credentials and verification results. Additional features and production hardening remain staged rather than faked.
