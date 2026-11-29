-- SONORA relational schema (SQLite dialect).
-- A PostgreSQL/Supabase mirror lives in docs/supabase-schema.sql.

PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
  id            TEXT PRIMARY KEY,
  email         TEXT NOT NULL UNIQUE COLLATE NOCASE,
  display_name  TEXT NOT NULL,
  password_hash TEXT,                      -- NULL when the account is OAuth-only
  avatar_color  TEXT NOT NULL DEFAULT '#B69CFF',
  role          TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
  created_at    TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  user_agent TEXT
);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);

CREATE TABLE IF NOT EXISTS artists (
  id         TEXT PRIMARY KEY,
  name       TEXT NOT NULL,
  bio        TEXT,
  genres     TEXT NOT NULL DEFAULT '[]',    -- JSON array
  accent     TEXT NOT NULL DEFAULT '#B69CFF',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS albums (
  id         TEXT PRIMARY KEY,
  title      TEXT NOT NULL,
  artist_id  TEXT NOT NULL REFERENCES artists(id) ON DELETE CASCADE,
  genre      TEXT,
  year       INTEGER,
  accent     TEXT NOT NULL DEFAULT '#B69CFF',
  cover_url  TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_albums_artist ON albums(artist_id);

CREATE TABLE IF NOT EXISTS tracks (
  id           TEXT PRIMARY KEY,
  title        TEXT NOT NULL,
  artist_id    TEXT NOT NULL REFERENCES artists(id) ON DELETE CASCADE,
  album_id     TEXT REFERENCES albums(id) ON DELETE SET NULL,
  duration_ms  INTEGER NOT NULL CHECK (duration_ms > 0),
  genre        TEXT,
  release_date TEXT,
  audio_url    TEXT NOT NULL,
  artwork_url  TEXT,
  track_number INTEGER NOT NULL DEFAULT 1,
  popularity   INTEGER NOT NULL DEFAULT 0,
  lyrics       TEXT,                        -- JSON array of {time, text}
  source       TEXT NOT NULL DEFAULT 'generated',  -- generated | upload
  owner_id     TEXT REFERENCES users(id) ON DELETE CASCADE,
  created_at   TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_tracks_artist ON tracks(artist_id);
CREATE INDEX IF NOT EXISTS idx_tracks_album ON tracks(album_id);
CREATE INDEX IF NOT EXISTS idx_tracks_genre ON tracks(genre);
CREATE INDEX IF NOT EXISTS idx_tracks_owner ON tracks(owner_id);

CREATE TABLE IF NOT EXISTS playlists (
  id           TEXT PRIMARY KEY,
  owner_id     TEXT REFERENCES users(id) ON DELETE CASCADE,  -- NULL = editorial
  title        TEXT NOT NULL,
  description  TEXT NOT NULL DEFAULT '',
  is_public    INTEGER NOT NULL DEFAULT 1,
  is_editorial INTEGER NOT NULL DEFAULT 0,
  accent       TEXT NOT NULL DEFAULT '#B69CFF',
  created_at   TEXT NOT NULL,
  updated_at   TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_playlists_owner ON playlists(owner_id);

CREATE TABLE IF NOT EXISTS playlist_tracks (
  id          TEXT PRIMARY KEY,
  playlist_id TEXT NOT NULL REFERENCES playlists(id) ON DELETE CASCADE,
  track_id    TEXT NOT NULL REFERENCES tracks(id) ON DELETE CASCADE,
  position    INTEGER NOT NULL,
  added_at    TEXT NOT NULL,
  added_by    TEXT REFERENCES users(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS idx_pt_playlist ON playlist_tracks(playlist_id, position);

CREATE TABLE IF NOT EXISTS liked_songs (
  user_id  TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  track_id TEXT NOT NULL REFERENCES tracks(id) ON DELETE CASCADE,
  liked_at TEXT NOT NULL,
  PRIMARY KEY (user_id, track_id)
);

CREATE TABLE IF NOT EXISTS play_history (
  id        TEXT PRIMARY KEY,
  user_id   TEXT REFERENCES users(id) ON DELETE CASCADE,  -- NULL = guest, ignored
  track_id  TEXT NOT NULL REFERENCES tracks(id) ON DELETE CASCADE,
  played_at TEXT NOT NULL,
  ms_played INTEGER NOT NULL DEFAULT 0,
  source    TEXT
);
CREATE INDEX IF NOT EXISTS idx_history_user ON play_history(user_id, played_at DESC);
CREATE INDEX IF NOT EXISTS idx_history_track ON play_history(track_id);

CREATE TABLE IF NOT EXISTS preferences (
  user_id            TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  accent_color       TEXT NOT NULL DEFAULT '#B69CFF',
  volume             REAL NOT NULL DEFAULT 0.8,
  crossfade_ms       INTEGER NOT NULL DEFAULT 0,
  show_visualizer    INTEGER NOT NULL DEFAULT 1,
  reduced_motion     INTEGER NOT NULL DEFAULT 0,
  queue_json         TEXT,
  updated_at         TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS uploads (
  id         TEXT PRIMARY KEY,
  user_id    TEXT REFERENCES users(id) ON DELETE CASCADE,
  track_id   TEXT REFERENCES tracks(id) ON DELETE CASCADE,
  filename   TEXT NOT NULL,
  mime       TEXT,
  bytes      INTEGER NOT NULL,
  created_at TEXT NOT NULL
);
