import { Router } from 'express';
import { visibleTrack } from './catalog.js';
import { db, nowIso, mapTrack, TRACK_SELECT, getPlaylistById, parseJson } from '../db/index.js';
import { asyncHandler, requireAuth, unauthorized, notFound, badRequest, str, bool, int, isHexColor } from '../http.js';

const router = Router();

/* ------------------------------------------------------------------ */
/* Liked songs                                                        */
/* ------------------------------------------------------------------ */
router.get('/likes', asyncHandler(async (req, res) => {
  if (!req.user) return res.json({ tracks: [] });
  const rows = db.prepare(`
    SELECT t.*, a.name AS artist_name, a.accent AS artist_accent,
           al.title AS album_title, al.accent AS album_accent, ls.liked_at
    FROM liked_songs ls
    JOIN tracks t ON t.id = ls.track_id
    JOIN artists a ON a.id = t.artist_id
    LEFT JOIN albums al ON al.id = t.album_id
    WHERE ls.user_id = ?
    ORDER BY ls.liked_at DESC
  `).all(req.user.id);
  res.json({ tracks: rows.map((r) => ({ ...mapTrack(r), likedAt: r.liked_at })).filter(t=>visibleTrack(t,req.user.id)) });
}));

router.put('/likes/:trackId', asyncHandler(async (req, res) => {
  if (!req.user) throw unauthorized();
  const track = db.prepare('SELECT * FROM tracks WHERE id = ?').get(req.params.trackId);
  if (!track || !visibleTrack(mapTrack(track),req.user.id)) throw notFound('Track not found');
  db.prepare('INSERT OR IGNORE INTO liked_songs (user_id, track_id, liked_at) VALUES (?,?,?)')
    .run(req.user.id, track.id, nowIso());
  res.json({ liked: true, trackId: track.id });
}));

router.delete('/likes/:trackId', asyncHandler(async (req, res) => {
  if (!req.user) throw unauthorized();
  db.prepare('DELETE FROM liked_songs WHERE user_id = ? AND track_id = ?').run(req.user.id, req.params.trackId);
  res.json({ liked: false, trackId: req.params.trackId });
}));

/* ------------------------------------------------------------------ */
/* Listening history                                                  */
/* ------------------------------------------------------------------ */
router.get('/history', asyncHandler(async (req, res) => {
  if (!req.user) return res.json({ items: [] });
  const limit = int(req.query.limit, { field: 'limit', min: 1, max: 200, fallback: 50 });
  const rows = db.prepare(`
    SELECT ph.id AS play_id, ph.played_at, ph.ms_played, ph.source, t.*,
           a.name AS artist_name, a.accent AS artist_accent,
           al.title AS album_title, al.accent AS album_accent
    FROM play_history ph
    JOIN tracks t ON t.id = ph.track_id
    JOIN artists a ON a.id = t.artist_id
    LEFT JOIN albums al ON al.id = t.album_id
    WHERE ph.user_id = ?
    ORDER BY ph.played_at DESC
    LIMIT ?
  `).all(req.user.id, limit);
  res.json({
    items: rows.map((r) => ({
      id: r.play_id, playedAt: r.played_at, msPlayed: r.ms_played, source: r.source,
      track: mapTrack(r),
    })),
  });
}));

router.post('/history', asyncHandler(async (req, res) => {
  if (!req.user) return res.json({ ok: true, recorded: false });
  const trackId = str(req.body?.trackId, { field: 'trackId', max: 80 });
  const track = db.prepare('SELECT id, duration_ms FROM tracks WHERE id = ?').get(trackId);
  if (!track) throw notFound('Track not found');
  const msPlayed = int(req.body?.msPlayed, { field: 'msPlayed', min: 0, max: 86_400_000, fallback: 0 }) || 0;
  db.prepare('INSERT INTO play_history (id, user_id, track_id, played_at, ms_played, source) VALUES (?,?,?,?,?,?)')
    .run(`ph_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`, req.user.id, track.id, nowIso(),
      Math.min(msPlayed, track.duration_ms), str(req.body?.source, { field: 'source', max: 40, optional: true }));
  res.status(201).json({ ok: true, recorded: true });
}));

router.delete('/history', asyncHandler(async (req, res) => {
  if (!req.user) throw unauthorized();
  db.prepare('DELETE FROM play_history WHERE user_id = ?').run(req.user.id);
  res.json({ ok: true });
}));

/* ------------------------------------------------------------------ */
/* Statistics                                                         */
/* ------------------------------------------------------------------ */
router.get('/stats', asyncHandler(async (req, res) => {
  if (!req.user) return res.json(emptyStats());
  const uid = req.user.id;

  const totals = db.prepare(`
    SELECT COUNT(*) AS plays, COALESCE(SUM(ms_played),0) AS ms
    FROM play_history WHERE user_id = ?
  `).get(uid);

  const topTracks = db.prepare(`
    SELECT t.*, a.name AS artist_name, a.accent AS artist_accent,
           al.title AS album_title, al.accent AS album_accent,
           COUNT(*) AS plays, COALESCE(SUM(ph.ms_played),0) AS ms
    FROM play_history ph
    JOIN tracks t ON t.id = ph.track_id
    JOIN artists a ON a.id = t.artist_id
    LEFT JOIN albums al ON al.id = t.album_id
    WHERE ph.user_id = ?
    GROUP BY t.id ORDER BY plays DESC, ms DESC LIMIT 10
  `).all(uid);

  const topArtists = db.prepare(`
    SELECT a.id, a.name, a.accent, COUNT(*) AS plays, COALESCE(SUM(ph.ms_played),0) AS ms
    FROM play_history ph
    JOIN tracks t ON t.id = ph.track_id
    JOIN artists a ON a.id = t.artist_id
    WHERE ph.user_id = ?
    GROUP BY a.id ORDER BY plays DESC, ms DESC LIMIT 8
  `).all(uid);

  const topGenres = db.prepare(`
    SELECT t.genre AS genre, COUNT(*) AS plays FROM play_history ph
    JOIN tracks t ON t.id = ph.track_id
    WHERE ph.user_id = ? AND t.genre != '' GROUP BY t.genre ORDER BY plays DESC LIMIT 6
  `).all(uid);

  const daily = db.prepare(`
    SELECT substr(played_at, 1, 10) AS day, COUNT(*) AS plays, COALESCE(SUM(ms_played),0) AS ms
    FROM play_history WHERE user_id = ? AND played_at >= ?
    GROUP BY day ORDER BY day ASC
  `).all(uid, new Date(Date.now() - 29 * 86400000).toISOString().slice(0, 10));

  const likedCount = db.prepare('SELECT COUNT(*) AS c FROM liked_songs WHERE user_id = ?').get(uid).c;
  const playlistCount = db.prepare('SELECT COUNT(*) AS c FROM playlists WHERE owner_id = ?').get(uid).c;

  res.json({
    totals: {
      plays: totals.plays,
      minutes: Math.round(totals.ms / 60000),
      liked: likedCount,
      playlists: playlistCount,
      uniqueTracks: db.prepare('SELECT COUNT(DISTINCT track_id) AS c FROM play_history WHERE user_id = ?').get(uid).c,
      uniqueArtists: db.prepare(`SELECT COUNT(DISTINCT t.artist_id) AS c FROM play_history ph
                                  JOIN tracks t ON t.id = ph.track_id WHERE ph.user_id = ?`).get(uid).c,
    },
    topTracks: topTracks.map((r) => ({ ...mapTrack(r), plays: r.plays, minutes: Math.round(r.ms / 60000) })),
    topArtists: topArtists.map((r) => ({ id: r.id, name: r.name, accent: r.accent, plays: r.plays, minutes: Math.round(r.ms / 60000) })),
    topGenres,
    daily,
  });
}));

function emptyStats() {
  return {
    totals: { plays: 0, minutes: 0, liked: 0, playlists: 0, uniqueTracks: 0, uniqueArtists: 0 },
    topTracks: [], topArtists: [], topGenres: [], daily: [],
  };
}

/* ------------------------------------------------------------------ */
/* Preferences                                                        */
/* ------------------------------------------------------------------ */
const DEFAULT_PREFS = {
  accentColor: '#B69CFF',
  volume: 0.8,
  crossfadeMs: 0,
  showVisualizer: true,
  reducedMotion: false,
  queue: null,
};

function readPreferences(userId) {
  const row = db.prepare('SELECT * FROM preferences WHERE user_id = ?').get(userId);
  if (!row) return { ...DEFAULT_PREFS };
  return {
    accentColor: row.accent_color,
    volume: row.volume,
    crossfadeMs: row.crossfade_ms,
    showVisualizer: !!row.show_visualizer,
    reducedMotion: !!row.reduced_motion,
    queue: parseJson(row.queue_json, null),
    updatedAt: row.updated_at,
  };
}

router.get('/preferences', asyncHandler(async (req, res) => {
  if (!req.user) return res.json({ preferences: DEFAULT_PREFS, persisted: false });
  res.json({ preferences: readPreferences(req.user.id), persisted: true });
}));

router.put('/preferences', asyncHandler(async (req, res) => {
  if (!req.user) throw unauthorized();
  const body = req.body || {};
  const current = readPreferences(req.user.id);
  const next = {
    accentColor: body.accentColor === undefined ? current.accentColor : body.accentColor,
    volume: body.volume === undefined ? current.volume : Number(body.volume),
    crossfadeMs: body.crossfadeMs === undefined ? current.crossfadeMs : Number(body.crossfadeMs),
    showVisualizer: body.showVisualizer === undefined ? current.showVisualizer : bool(body.showVisualizer),
    reducedMotion: body.reducedMotion === undefined ? current.reducedMotion : bool(body.reducedMotion),
    queue: body.queue === undefined ? current.queue : body.queue,
  };
  if (!isHexColor(next.accentColor)) throw badRequest('accentColor must be a hex color');
  if (!Number.isFinite(next.volume) || next.volume < 0 || next.volume > 1) throw badRequest('volume must be between 0 and 1');
  if (!Number.isFinite(next.crossfadeMs) || next.crossfadeMs < 0 || next.crossfadeMs > 12000) {
    throw badRequest('crossfadeMs must be between 0 and 12000');
  }
  const queueJson = next.queue == null ? null : JSON.stringify(next.queue);
  if (queueJson && Buffer.byteLength(queueJson, 'utf8') > 200000) {
    throw badRequest('queue data must not exceed 200 KB');
  }
  db.prepare(`
    INSERT INTO preferences (user_id, accent_color, volume, crossfade_ms, show_visualizer, reduced_motion, queue_json, updated_at)
    VALUES (?,?,?,?,?,?,?,?)
    ON CONFLICT(user_id) DO UPDATE SET
      accent_color=excluded.accent_color, volume=excluded.volume, crossfade_ms=excluded.crossfade_ms,
      show_visualizer=excluded.show_visualizer, reduced_motion=excluded.reduced_motion,
      queue_json=excluded.queue_json, updated_at=excluded.updated_at
  `).run(
    req.user.id, next.accentColor, next.volume, Math.round(next.crossfadeMs),
    next.showVisualizer ? 1 : 0, next.reducedMotion ? 1 : 0,
    queueJson, nowIso()
  );
  res.json({ preferences: readPreferences(req.user.id), persisted: true });
}));

/* ------------------------------------------------------------------ */
/* Library overview                                                   */
/* ------------------------------------------------------------------ */
router.get('/library', asyncHandler(async (req, res) => {
  if (!req.user) {
    const editorial = db.prepare(`
      SELECT p.*, NULL AS owner_name,
        (SELECT COUNT(*) FROM playlist_tracks pt WHERE pt.playlist_id = p.id) AS track_count
      FROM playlists p WHERE p.is_editorial = 1 ORDER BY p.title
    `).all();
    return res.json({
      likedCount: 0, playlists: editorial.map((r) => ({
        id: r.id, title: r.title, description: r.description, accent: r.accent,
        isPublic: true, isEditorial: true, ownerName: 'SONORA', trackCount: r.track_count,
      })), artists: [], albums: [],
    });
  }
  const playlists = db.prepare(`
    SELECT p.*, (SELECT COUNT(*) FROM playlist_tracks pt WHERE pt.playlist_id = p.id) AS track_count
    FROM playlists p WHERE p.owner_id = ? ORDER BY p.updated_at DESC
  `).all(req.user.id);
  const artists = db.prepare(`
    SELECT a.*, COUNT(ls.track_id) AS liked_count FROM liked_songs ls
    JOIN tracks t ON t.id = ls.track_id JOIN artists a ON a.id = t.artist_id
    WHERE ls.user_id = ? GROUP BY a.id ORDER BY liked_count DESC LIMIT 12
  `).all(req.user.id);
  const albums = db.prepare(`
    SELECT al.*, a.name AS artist_name, a.accent AS artist_accent, COUNT(ls.track_id) AS liked_count
    FROM liked_songs ls JOIN tracks t ON t.id = ls.track_id
    JOIN albums al ON al.id = t.album_id JOIN artists a ON a.id = al.artist_id
    WHERE ls.user_id = ? GROUP BY al.id ORDER BY liked_count DESC LIMIT 12
  `).all(req.user.id);
  const likedCount = db.prepare('SELECT COUNT(*) AS c FROM liked_songs WHERE user_id = ?').get(req.user.id).c;

  res.json({
    likedCount,
    playlists: playlists.map((r) => ({
      id: r.id, title: r.title, description: r.description, accent: r.accent,
      isPublic: !!r.is_public, isEditorial: !!r.is_editorial, ownerName: null, trackCount: r.track_count,
      updatedAt: r.updated_at,
    })),
    artists: artists.map((r) => ({ id: r.id, name: r.name, accent: r.accent, likedCount: r.liked_count })),
    albums: albums.map((r) => ({
      id: r.id, title: r.title, accent: r.accent, artistName: r.artist_name,
      artistAccent: r.artist_accent, likedCount: r.liked_count,
    })),
  });
}));

export default router;
