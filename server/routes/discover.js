import { Router } from 'express';
import { db, TRACK_SELECT, mapTrack, mapAlbum, mapArtist } from '../db/index.js';
import { asyncHandler } from '../http.js';
import { similarTracks } from './catalog.js';

const router = Router();

function editorialPlaylists(limit = 6) {
  return db.prepare(`
    SELECT p.*, NULL AS owner_name,
      (SELECT COUNT(*) FROM playlist_tracks pt WHERE pt.playlist_id = p.id) AS track_count,
      (SELECT COALESCE(SUM(t.duration_ms),0) FROM playlist_tracks pt JOIN tracks t ON t.id = pt.track_id
        WHERE pt.playlist_id = p.id) AS duration_ms
    FROM playlists p WHERE p.is_editorial = 1 ORDER BY p.title LIMIT ?
  `).all(limit).map((r) => ({
    id: r.id, title: r.title, description: r.description, accent: r.accent,
    isEditorial: true, ownerName: 'SONORA', trackCount: r.track_count, durationMs: r.duration_ms,
  }));
}

/**
 * GET /api/discover/home — everything the Home page needs in one round trip.
 */
router.get('/home', asyncHandler(async (req, res) => {
  const greeting = greetingFor(new Date());
  const trending = db.prepare(`
    ${TRACK_SELECT}
    WHERE t.source != 'upload'
    ORDER BY t.popularity DESC, t.created_at DESC LIMIT 12
  `).all().map(mapTrack);

  const recentlyAdded = db.prepare(`
    ${TRACK_SELECT}
    WHERE t.source != 'upload'
    ORDER BY t.release_date DESC, t.created_at DESC LIMIT 10
  `).all().map(mapTrack);

  const dayGenres = db.prepare(`
    SELECT t.genre AS name, COUNT(*) AS track_count, MIN(al.accent) AS accent
    FROM tracks t LEFT JOIN albums al ON al.id = t.album_id
    WHERE t.source != 'upload' AND t.genre != '' GROUP BY t.genre ORDER BY track_count DESC
  `).all();

  const featuredAlbums = db.prepare(`
    SELECT al.*, a.name AS artist_name, a.accent AS artist_accent,
      (SELECT COUNT(*) FROM tracks t WHERE t.album_id = al.id) AS track_count
    FROM albums al JOIN artists a ON a.id = al.artist_id
    ORDER BY al.year DESC, track_count DESC LIMIT 8
  `).all().map(mapAlbum);

  const popularArtists = db.prepare(`
    SELECT a.*, COUNT(t.id) AS track_count,
      COALESCE(SUM(t.popularity),0) AS score
    FROM artists a LEFT JOIN tracks t ON t.artist_id = a.id
    WHERE a.id NOT LIKE 'artist\_upload\_%' ESCAPE '\\'
    GROUP BY a.id ORDER BY score DESC LIMIT 8
  `).all().map((r) => ({ ...mapArtist(r), trackCount: r.track_count }));

  let recent = [];
  let recommended = [];
  let forYou = [];
  let topGenres = [];

  if (req.user) {
    recent = db.prepare(`
      SELECT t.*, a.name AS artist_name, a.accent AS artist_accent,
             al.title AS album_title, al.accent AS album_accent, MAX(ph.played_at) AS last_played
      FROM play_history ph
      JOIN tracks t ON t.id = ph.track_id
      JOIN artists a ON a.id = t.artist_id
      LEFT JOIN albums al ON al.id = t.album_id
      WHERE ph.user_id = ?
      GROUP BY t.id ORDER BY last_played DESC LIMIT 12
    `).all(req.user.id).map((r) => ({ ...mapTrack(r), lastPlayed: r.last_played }));

    topGenres = db.prepare(`
      SELECT t.genre AS genre, COUNT(*) AS plays FROM play_history ph
      JOIN tracks t ON t.id = ph.track_id
      WHERE ph.user_id = ? AND t.genre != ''
      GROUP BY t.genre ORDER BY plays DESC LIMIT 3
    `).all(req.user.id);

    const played = db.prepare('SELECT track_id FROM play_history WHERE user_id = ?').all(req.user.id).map((r) => r.track_id);
    const playedSet = new Set(played);
    const liked = new Set(db.prepare('SELECT track_id FROM liked_songs WHERE user_id = ?').all(req.user.id).map((r) => r.track_id));

    recommended = recommendationsFor(req.user.id, topGenres, playedSet, liked, 10);
    forYou = recommendationsFor(req.user.id, topGenres, new Set(), new Set(), 6, true);
  } else {
    recommended = trending.slice(0, 8);
  }

  res.json({
    greeting,
    trending,
    recentlyAdded,
    featuredAlbums,
    popularArtists,
    genres: dayGenres.map((g) => ({ name: g.name, trackCount: g.track_count, accent: g.accent || '#B69CFF' })),
    editorialPlaylists: editorialPlaylists(6),
    recentlyPlayed: recent,
    recommended,
    becauseYouLike: forYou,
    topGenres,
    personalized: Boolean(req.user),
  });
}));

/**
 * GET /api/discover/recommendations
 */
router.get('/recommendations', asyncHandler(async (req, res) => {
  if (!req.user) {
    const tracks = db.prepare(`${TRACK_SELECT} WHERE t.source != 'upload' ORDER BY t.popularity DESC LIMIT 12`).all().map(mapTrack);
    return res.json({ tracks, personalized: false, reason: 'Popular on SONORA' });
  }
  const topGenres = db.prepare(`
    SELECT t.genre AS genre, COUNT(*) AS plays FROM play_history ph
    JOIN tracks t ON t.id = ph.track_id
    WHERE ph.user_id = ? AND t.genre != '' GROUP BY t.genre ORDER BY plays DESC LIMIT 3
  `).all(req.user.id);
  const played = new Set(db.prepare('SELECT track_id FROM play_history WHERE user_id = ?').all(req.user.id).map((r) => r.track_id));
  const liked = new Set(db.prepare('SELECT track_id FROM liked_songs WHERE user_id = ?').all(req.user.id).map((r) => r.track_id));
  const tracks = recommendationsFor(req.user.id, topGenres, played, liked, 15);
  res.json({
    tracks,
    personalized: true,
    reason: topGenres.length ? `Because you listen to ${topGenres[0].genre}` : 'Popular on SONORA',
  });
}));

function recommendationsFor(userId, topGenres, playedSet, likedSet, limit = 10, unplayedOnly = false) {
  const genres = topGenres.map((g) => g.genre);
  const genreList = genres.length ? genres : [null];
  const placeholders = genreList.map(() => '?').join(',');
  const rows = db.prepare(`
    ${TRACK_SELECT}
    WHERE t.source != 'upload' AND (? IS NULL OR t.genre IN (${placeholders}))
    ORDER BY t.popularity DESC LIMIT 120
  `).all(genreList[0], ...genreList);

  const scored = rows
    .filter((r) => (unplayedOnly ? !playedSet.has(r.id) : true))
    .map((r) => {
      let score = r.popularity / 100;
      if (playedSet.has(r.id)) score -= 0.55;
      if (likedSet.has(r.id)) score -= 0.3;
      if (genres.includes(r.genre)) score += 0.35;
      return { row: r, score };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((s) => mapTrack(s.row));

  if (scored.length < limit) {
    const extra = db.prepare(`${TRACK_SELECT} WHERE t.source != 'upload' ORDER BY t.popularity DESC LIMIT 40`).all()
      .map(mapTrack)
      .filter((t) => !scored.some((s) => s.id === t.id))
      .slice(0, limit - scored.length);
    return [...scored, ...extra];
  }
  return scored;
}

/**
 * GET /api/discover/trending?genre=
 */
router.get('/trending', asyncHandler(async (req, res) => {
  const genre = req.query.genre ? String(req.query.genre) : null;
  const rows = db.prepare(`
    ${TRACK_SELECT}
    WHERE t.source != 'upload' AND (? IS NULL OR t.genre = ?)
    ORDER BY t.popularity DESC LIMIT 25
  `).all(genre, genre).map(mapTrack);
  res.json({ tracks: rows, genre });
}));

/**
 * GET /api/discover/similar/:trackId
 */
router.get('/similar/:trackId', asyncHandler(async (req, res) => {
  res.json({ tracks: similarTracks(req.params.trackId, 10) });
}));

/**
 * GET /api/discover/genre/:name — genre page payload
 */
router.get('/genre/:name', asyncHandler(async (req, res) => {
  const genre = req.params.name;
  const tracks = db.prepare(`${TRACK_SELECT} WHERE t.source != 'upload' AND t.genre = ? ORDER BY t.popularity DESC`).all(genre).map(mapTrack);
  const albums = db.prepare(`
    SELECT al.*, a.name AS artist_name, a.accent AS artist_accent,
      (SELECT COUNT(*) FROM tracks t WHERE t.album_id = al.id) AS track_count
    FROM albums al JOIN artists a ON a.id = al.artist_id
    WHERE al.genre = ? ORDER BY al.year DESC
  `).all(genre).map(mapAlbum);
  const artists = db.prepare(`
    SELECT a.*, COUNT(t.id) AS track_count FROM artists a
    JOIN tracks t ON t.artist_id = a.id
    WHERE t.source != 'upload' AND t.genre = ? GROUP BY a.id ORDER BY track_count DESC LIMIT 8
  `).all(genre).map((r) => ({ ...mapArtist(r), trackCount: r.track_count }));
  if (!tracks.length && !albums.length) {
    return res.status(404).json({ error: `No music in genre "${genre}"` });
  }
  res.json({ genre, tracks, albums, artists });
}));

function greetingFor(date) {
  const h = date.getHours();
  if (h < 5) return 'Still up?';
  if (h < 12) return 'Good morning';
  if (h < 18) return 'Good afternoon';
  return 'Good evening';
}

export default router;
