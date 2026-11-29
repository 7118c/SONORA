# Supabase integration boundary (not connected)

The working app currently uses Express, SQLite and its own sessions. `SUPABASE_URL`, `SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY` in `server/config.js` are configuration placeholders only; they do not change the active database or authentication provider. No Supabase SDK is installed and there is no automatic connection or migration.

To integrate a Supabase project:

1. Create a Supabase project, enable the desired authentication methods and provide `SUPABASE_URL` and a publishable/anon key. Keep the service-role key on the server only; never put it in Vite variables or browser code.
2. Design a Postgres migration based on `server/db/schema.sql`. Replace SQLite syntax and data types, link profiles to `auth.users`, migrate existing IDs and media URLs, and ensure uniqueness/indexes. Use a staging database and verify before migrating real data.
3. Implement a server-side repository adapter for the existing routes and a Supabase Auth adapter to replace `server/auth.js` and `attachUser`. Verify JWTs server-side and define a clear migration for existing users; SQLite password hashes cannot simply become Supabase accounts. Do not run two conflicting auth systems without a migration strategy.
4. Enable and test row-level security on all user-owned tables: only an owner may mutate playlists, likes, history, preferences and uploads; read only public playlists or the owner's private playlists. Public catalog reads must exclude private uploads. Ensure service-role paths do not bypass authorization checks. Use private storage buckets and scoped signed URLs for private audio.
5. Add migration, concurrency, RLS, auth and storage integration tests against a disposable Supabase project. Move writes, then reads, behind the new adapters. Until that work is done, the SQLite API remains the only active implementation.

External audio providers require a separate licensed provider interface, credentials, rights review, playback restrictions and attribution as required by the provider. Do not scrape Spotify.
