/**
 * Seeds the SONORA database from the original demo catalog.
 * Idempotent: safe to run on every boot (upserts by id).
 */
import fs from 'node:fs';
import path from 'node:path';
import { db, migrate, nowIso } from '../db/index.js';
import { config } from '../config.js';
import { hashPassword } from '../auth.js';
import {
  genres, artists, albums, tracks, lyrics, playlists,
  releaseDateFor, resolveTrack,
} from '../data/catalog.js';

function wavDurationMs(file) {
  try {
    const fd = fs.openSync(file, 'r');
    const head = Buffer.alloc(64);
    fs.readSync(fd, head, 0, 64, 0);
    fs.closeSync(fd);
    if (head.toString('ascii', 0, 4) !== 'RIFF') return null;
    const byteRate = head.readUInt32LE(28);
    const dataSize = head.readUInt32LE(40);
    if (!byteRate) return null;
    return Math.round((dataSize / byteRate) * 1000);
  } catch {
    return null;
  }
}

function estimateDurationMs(track) {
  const barDur = (60 / track.bpm) * 4;
  return Math.round((track.bars * barDur + 2) * 1000);
}

export function seed({ force = false } = {}) {
  migrate();

  const counts = db.prepare('SELECT (SELECT COUNT(*) FROM tracks) AS t, (SELECT COUNT(*) FROM users) AS u').get();
  if (!force && counts.t > 0) {
    ensureDemoUser();
    return { skipped: true, tracks: counts.t };
  }

  let manifest = {};
  try { manifest = JSON.parse(fs.readFileSync(path.join(config.audioDir, "manifest.json"), "utf8")); } catch {}
  const now = nowIso();
  const insertArtist = db.prepare(`
    INSERT INTO artists (id, name, bio, genres, accent, created_at) VALUES (@id, @name, @bio, @genres, @accent, @created_at)
    ON CONFLICT(id) DO UPDATE SET name=excluded.name, bio=excluded.bio, genres=excluded.genres, accent=excluded.accent
  `);
  const insertAlbum = db.prepare(`
    INSERT INTO albums (id, title, artist_id, genre, year, accent, created_at) VALUES (@id, @title, @artist_id, @genre, @year, @accent, @created_at)
    ON CONFLICT(id) DO UPDATE SET title=excluded.title, artist_id=excluded.artist_id, genre=excluded.genre, year=excluded.year, accent=excluded.accent
  `);
  const insertTrack = db.prepare(`
    INSERT INTO tracks (id, title, artist_id, album_id, duration_ms, genre, release_date, audio_url, artwork_url,
                        track_number, popularity, lyrics, source, owner_id, created_at)
    VALUES (@id, @title, @artist_id, @album_id, @duration_ms, @genre, @release_date, @audio_url, @artwork_url,
            @track_number, @popularity, @lyrics, @source, NULL, @created_at)
    ON CONFLICT(id) DO UPDATE SET
      title=excluded.title, artist_id=excluded.artist_id, album_id=excluded.album_id,
      duration_ms=excluded.duration_ms, genre=excluded.genre, release_date=excluded.release_date,
      audio_url=excluded.audio_url, track_number=excluded.track_number, popularity=excluded.popularity,
      lyrics=excluded.lyrics
  `);
  const insertPlaylist = db.prepare(`
    INSERT INTO playlists (id, owner_id, title, description, is_public, is_editorial, accent, created_at, updated_at)
    VALUES (@id, NULL, @title, @description, 1, 1, @accent, @created_at, @updated_at)
    ON CONFLICT(id) DO UPDATE SET title=excluded.title, description=excluded.description, accent=excluded.accent
  `);
  const insertEntry = db.prepare(`
    INSERT INTO playlist_tracks (id, playlist_id, track_id, position, added_at) VALUES (?,?,?,?,?)
  `);

  db.transaction(() => {
    for (const a of artists) {
      insertArtist.run({
        id: a.id, name: a.name, bio: a.bio, genres: JSON.stringify(a.genres), accent: a.accent, created_at: now,
      });
    }

    for (const al of albums) {
      insertAlbum.run({
        id: al.id, title: al.title, artist_id: al.artistId, genre: al.genre,
        year: al.year, accent: al.accent, created_at: now,
      });
    }

    // Order tracks by album so track numbers are stable.
    const perAlbum = new Map();
    for (const t of tracks) {
      const n = (perAlbum.get(t.albumId) || 0) + 1;
      perAlbum.set(t.albumId, n);
      const { album, artist } = resolveTrack(t);
      const file = path.join(config.audioDir, `${t.id}.wav`);
      const durationMs = wavDurationMs(file) || (manifest[t.id] ? Math.round(manifest[t.id] * 1000) : estimateDurationMs(t));
      const extension = fs.existsSync(path.join(config.audioDir, `${t.id}.mp3`)) ? "mp3" : "wav";
      insertTrack.run({
        id: t.id,
        title: t.title,
        artist_id: artist.id,
        album_id: album.id,
        duration_ms: durationMs,
        genre: album.genre,
        release_date: releaseDateFor(t, album),
        audio_url: `/media/audio/${t.id}.${extension}`,
        artwork_url: null,
        track_number: n,
        popularity: t.popularity,
        lyrics: lyrics[t.id] ? JSON.stringify(lyrics[t.id].map(([time, text]) => ({ time, text }))) : null,
        source: 'generated',
        created_at: now,
      });
    }

    for (const p of playlists) {
      insertPlaylist.run({
        id: p.id, title: p.title, description: p.description, accent: p.accent,
        created_at: now, updated_at: now,
      });
      db.prepare('DELETE FROM playlist_tracks WHERE playlist_id = ? AND track_id NOT IN (' +
        p.tracks.map(() => '?').join(',') + ')').run(p.id, ...p.tracks);
      p.tracks.forEach((trackId, i) => {
        const exists = db.prepare('SELECT 1 FROM playlist_tracks WHERE playlist_id=? AND track_id=?').get(p.id, trackId);
        if (!exists) insertEntry.run(`pt_seed_${p.id}_${trackId}`, p.id, trackId, i + 1, now);
        else db.prepare('UPDATE playlist_tracks SET position=? WHERE playlist_id=? AND track_id=?').run(i + 1, p.id, trackId);
      });
    }
  })();

  const demo = ensureDemoUser();

  return {
    artists: artists.length,
    albums: albums.length,
    tracks: tracks.length,
    playlists: playlists.length,
    demoUser: demo.email,
  };
}

/** Demo account so reviewers can test instantly. */
export function ensureDemoUser() {
  const email = 'demo@sonora.app';
  let row = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  if (!row) {
    db.prepare(`INSERT INTO users (id, email, display_name, password_hash, avatar_color, role, created_at)
                VALUES (?,?,?,?,?,?,?)`)
      .run('usr_demo', email, 'Demo Listener', hashPassword('sonora123'), '#B69CFF', 'user', nowIso());
    row = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  }
  db.prepare(`INSERT INTO preferences (user_id, accent_color, volume, crossfade_ms, show_visualizer, reduced_motion, updated_at)
              VALUES (?,?,?,?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET accent_color=CASE WHEN preferences.accent_color='#22c55e' THEN excluded.accent_color ELSE preferences.accent_color END`)
    .run(row.id, '#B69CFF', 0.8, 0, 1, 0, nowIso());
  seedDemoLibrary(row.id);
  return { id: row.id, email: row.email };
}

/** A couple of personal playlists, likes and listening history for the demo user. */
function seedDemoLibrary(userId) {
  const existing = db.prepare('SELECT COUNT(*) AS c FROM playlists WHERE owner_id = ?').get(userId).c;
  const now = nowIso();
  if (existing === 0) {
    const mk = (id, title, description, accent, isPublic, trackIds) => {
      db.prepare(`INSERT INTO playlists (id, owner_id, title, description, is_public, is_editorial, accent, created_at, updated_at)
                  VALUES (?,?,?,?,?,0,?,?,?)`)
        .run(id, userId, title, description, isPublic ? 1 : 0, accent, now, now);
      trackIds.forEach((tid, i) => {
        db.prepare('INSERT INTO playlist_tracks (id, playlist_id, track_id, position, added_at) VALUES (?,?,?,?,?)')
          .run(`pt_${id}_${tid}`, id, tid, i + 1, now);
      });
    };
    mk('pl_demo_drive', 'Night Shift', 'Everything I play after 11pm.', '#38bdf8', true, [
      'tail-light-ghost', 'chrome-highway', 'hologram', 'deep-current', 'smoke-ring',
    ]);
    mk('pl_demo_soft', 'Soft Mornings', 'Slow starts, no alarms.', '#fbbf24', false, [
      'golden-hour', 'paper-rooms', 'window-seat', 'mar-abierto', 'laundry-day',
    ]);
  }

  const liked = db.prepare('SELECT COUNT(*) AS c FROM liked_songs WHERE user_id = ?').get(userId).c;
  if (liked === 0) {
    const seeds = ['afterglow', 'rain-on-glass', 'slow-light', 'cartas-del-sur', 'terrace-morning', 'paper-rooms', 'hologram'];
    seeds.forEach((tid, i) => {
      db.prepare('INSERT OR IGNORE INTO liked_songs (user_id, track_id, liked_at) VALUES (?,?,?)')
        .run(userId, tid, new Date(Date.now() - i * 3600_000).toISOString());
    });
  }

  const hist = db.prepare('SELECT COUNT(*) AS c FROM play_history WHERE user_id = ?').get(userId).c;
  if (hist === 0) {
    const plays = [
      ['chrome-highway', 26], ['rain-on-glass', 44], ['afterglow', 12], ['terrace-morning', 58],
      ['slow-light', 8], ['three-am-study', 70], ['cartas-del-sur', 31], ['deep-current', 19],
      ['paper-rooms', 90], ['hologram', 15], ['golden-hour', 5], ['aurora-field-i', 46],
      ['blue-hour-waltz', 52], ['peripheral', 63], ['velvet-hours', 76], ['kitchen-disco', 39],
      ['weightless-pt1', 84], ['last-call', 22],
    ];
    plays.forEach(([tid, hoursAgo], i) => {
      const track = db.prepare('SELECT duration_ms FROM tracks WHERE id = ?').get(tid);
      if (!track) return;
      db.prepare('INSERT INTO play_history (id, user_id, track_id, played_at, ms_played, source) VALUES (?,?,?,?,?,?)')
        .run(`ph_demo_${i}`, userId, tid, new Date(Date.now() - hoursAgo * 3600_000).toISOString(),
          Math.round(track.duration_ms * 0.86), 'demo');
    });
  }
}

if (process.argv[1] && process.argv[1].endsWith('seed.js')) {
  const result = seed({ force: process.argv.includes('--force') });
  console.log('seed complete', result);
}
