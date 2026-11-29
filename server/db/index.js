import fs from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';
import { config } from '../config.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

fs.mkdirSync(path.dirname(config.dbFile), { recursive: true });

export const db = new Database(config.dbFile);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

export function migrate() {
  const schema = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
  db.exec(schema);
  const columns = db.prepare("PRAGMA table_info(uploads)").all();
  if (!columns.some(c => c.name === "is_public")) db.exec("ALTER TABLE uploads ADD COLUMN is_public INTEGER NOT NULL DEFAULT 0");
}

const SECRET = config.secret;

export const nowIso = () => new Date().toISOString();
export const uid = (prefix = '') => prefix + crypto.randomUUID();

export function parseJson(value, fallback) {
  if (value == null || value === '') return fallback;
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
}

/* ------------------------------------------------------------------ */
/* row mappers — DB shape → API shape                                 */
/* ------------------------------------------------------------------ */

export function mapArtist(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    bio: row.bio || '',
    genres: parseJson(row.genres, []),
    accent: row.accent,
  };
}

export function mapAlbum(row) {
  if (!row) return null;
  return {
    id: row.id,
    title: row.title,
    artistId: row.artist_id,
    artistName: row.artist_name || row.artist || undefined,
    artistAccent: row.artist_accent || undefined,
    genre: row.genre || '',
    year: row.year,
    accent: row.accent,
    coverUrl: row.cover_url || null,
    trackCount: row.track_count ?? undefined,
  };
}

export function mapTrack(row) {
  if (!row) return null;
  return {
    id: row.id,
    title: row.title,
    artistId: row.artist_id,
    artist: row.artist_name,
    artistAccent: row.artist_accent || null,
    albumId: row.album_id,
    album: row.album_title || null,
    albumAccent: row.album_accent || null,
    durationMs: row.duration_ms,
    genre: row.genre || '',
    releaseDate: row.release_date || null,
    audioUrl: row.audio_url,
    artworkUrl: row.artwork_url || null,
    trackNumber: row.track_number,
    popularity: row.popularity,
    lyrics: parseJson(row.lyrics, null),
    source: row.source,
    provider: row.source === 'audius' ? 'audius' : 'local',
    providerId: row.source === 'audius' ? row.id.slice(7) : null,
    ownerId: row.owner_id || null,
  };
}

export const TRACK_SELECT = `
  SELECT t.*, a.name AS artist_name, a.accent AS artist_accent,
         al.title AS album_title, al.accent AS album_accent
  FROM tracks t
  JOIN artists a ON a.id = t.artist_id
  LEFT JOIN albums al ON al.id = t.album_id
`;

export function mapPlaylist(row, tracks = undefined) {
  if (!row) return null;
  const out = {
    id: row.id,
    title: row.title,
    description: row.description || '',
    isPublic: !!row.is_public,
    isEditorial: !!row.is_editorial,
    accent: row.accent,
    ownerId: row.owner_id || null,
    ownerName: row.owner_name || (row.is_editorial ? 'SONORA' : null),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    trackCount: row.track_count ?? undefined,
    durationMs: row.duration_ms ?? undefined,
  };
  if (tracks) out.tracks = tracks;
  return out;
}

export const PLAYLIST_SELECT = `
  SELECT p.*, u.display_name AS owner_name,
    (SELECT COUNT(*) FROM playlist_tracks pt WHERE pt.playlist_id = p.id) AS track_count,
    (SELECT COALESCE(SUM(t.duration_ms), 0) FROM playlist_tracks pt
       JOIN tracks t ON t.id = pt.track_id WHERE pt.playlist_id = p.id) AS duration_ms
  FROM playlists p
  LEFT JOIN users u ON u.id = p.owner_id
`;

export function playlistTracks(playlistId) {
  const rows = db.prepare(`
    SELECT t.*, a.name AS artist_name, a.accent AS artist_accent,
           al.title AS album_title, al.accent AS album_accent,
           pt.id AS entry_id, pt.position, pt.added_at
    FROM playlist_tracks pt
    JOIN tracks t ON t.id = pt.track_id
    JOIN artists a ON a.id = t.artist_id
    LEFT JOIN albums al ON al.id = t.album_id
    WHERE pt.playlist_id = ?
    ORDER BY pt.position ASC
  `).all(playlistId);
  return rows.map((r) => ({ ...mapTrack(r), entryId: r.entry_id, position: r.position, addedAt: r.added_at }));
}

export function getTrackById(id) {
  return mapTrack(db.prepare(`${TRACK_SELECT} WHERE t.id = ?`).get(id));
}

export function getPlaylistById(id) {
  const row = db.prepare(`${PLAYLIST_SELECT} WHERE p.id = ?`).get(id);
  if (!row) return null;
  return mapPlaylist(row, playlistTracks(id));
}
