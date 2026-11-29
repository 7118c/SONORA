import { Router } from 'express';
import {
  db, TRACK_SELECT, mapTrack, mapAlbum, mapArtist, getTrackById, playlistTracks,
} from '../db/index.js';
import { asyncHandler, notFound, oneOf, int, paginate, badRequest } from '../http.js';

const router = Router();

/* ------------------------------------------------------------------ */
/* GET /api/tracks                                                    */
/* ------------------------------------------------------------------ */
const SORTABLE = {
  popularity: 't.popularity DESC',
  title: 't.title COLLATE NOCASE ASC',
  artist: 'a.name COLLATE NOCASE ASC',
  album: 'al.title COLLATE NOCASE ASC',
  duration: 't.duration_ms ASC',
  release: 't.release_date DESC',
  created: 't.created_at DESC',
};

router.get('/tracks', asyncHandler(async (req, res) => {
  const { limit, offset } = paginate(req.query);
  const sort = oneOf(req.query.sort, Object.keys(SORTABLE), 'sort', 'popularity');
  const dir = oneOf(req.query.order, ['asc', 'desc'], 'order', 'desc');
  const where = ["(t.source != 'upload' OR t.owner_id = ? OR EXISTS (SELECT 1 FROM uploads u WHERE u.track_id=t.id AND u.is_public=1))"];
  const params = [req.user?.id || null];

  if (req.query.genre) { where.push('t.genre = ?'); params.push(String(req.query.genre)); }
  if (req.query.artistId) { where.push('t.artist_id = ?'); params.push(String(req.query.artistId)); }
  if (req.query.albumId) { where.push('t.album_id = ?'); params.push(String(req.query.albumId)); }
  if (req.query.source) { where.push('t.source = ?'); params.push(String(req.query.source)); }
  if (req.query.minDuration) { where.push('t.duration_ms >= ?'); params.push(int(req.query.minDuration, { min: 0, field: 'minDuration' }) ?? 0); }
  if (req.query.maxDuration) { where.push('t.duration_ms <= ?'); params.push(int(req.query.maxDuration, { min: 0, field: 'maxDuration' }) ?? 0); }

  const sortExpr = SORTABLE[sort];
  const ordered = dir === 'asc' && sortExpr.includes(' DESC')
    ? sortExpr.replace(' DESC', ' ASC')
    : dir === 'desc' && sortExpr.includes(' ASC')
      ? sortExpr.replace(' ASC', ' DESC')
      : sortExpr;

  const sql = `${TRACK_SELECT} ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY ${ordered} LIMIT ? OFFSET ?`;
  const rows = db.prepare(sql).all(...params, limit, offset);
  const total = db.prepare(`SELECT COUNT(*) AS c FROM tracks t ${where.length ? 'WHERE ' + where.join(' AND ') : ''}`)
    .get(...params).c;
  res.json({ tracks: rows.map(mapTrack), total, limit, offset });
}));

/* ------------------------------------------------------------------ */
/* GET /api/tracks/:id                                                */
/* ------------------------------------------------------------------ */
router.get('/tracks/:id', asyncHandler(async (req, res) => {
  const track = getTrackById(req.params.id);
  if (!track || !visibleTrack(track, req.user?.id)) throw notFound('Track not found');
  const album = track.albumId ? db.prepare('SELECT * FROM albums WHERE id = ?').get(track.albumId) : null;
  res.json({
    track,
    album: album ? mapAlbum({ ...album, artist_name: track.artist }) : null,
    similar: similarTracks(track.id, 6),
  });
}));

/* ------------------------------------------------------------------ */
/* albums / artists                                                   */
/* ------------------------------------------------------------------ */
const ALBUM_SELECT = `
  SELECT al.*, a.name AS artist_name, a.accent AS artist_accent,
    (SELECT COUNT(*) FROM tracks t WHERE t.album_id = al.id) AS track_count
  FROM albums al JOIN artists a ON a.id = al.artist_id
`;

router.get('/albums', asyncHandler(async (req, res) => {
  const where = [];
  const params = [];
  if (req.query.genre) { where.push('al.genre = ?'); params.push(String(req.query.genre)); }
  if (req.query.artistId) { where.push('al.artist_id = ?'); params.push(String(req.query.artistId)); }
  const sort = oneOf(req.query.sort, ['newest', 'title', 'artist'], 'sort', 'newest');
  const order = sort === 'newest' ? 'al.year DESC, al.title ASC'
    : sort === 'title' ? 'al.title COLLATE NOCASE ASC'
      : 'a.name COLLATE NOCASE ASC';
  const rows = db.prepare(`${ALBUM_SELECT} ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY ${order}`)
    .all(...params);
  res.json({ albums: rows.map(mapAlbum) });
}));

router.get('/albums/:id', asyncHandler(async (req, res) => {
  const row = db.prepare(`${ALBUM_SELECT} WHERE al.id = ?`).get(req.params.id);
  if (!row) throw notFound('Album not found');
  const tracks = db.prepare(`${TRACK_SELECT} WHERE t.album_id = ? ORDER BY t.track_number ASC`).all(req.params.id).map(mapTrack);
  const artist = db.prepare('SELECT * FROM artists WHERE id = ?').get(row.artist_id);
  res.json({
    album: mapAlbum(row),
    artist: mapArtist(artist),
    tracks,
    related: db.prepare(`${ALBUM_SELECT} WHERE al.artist_id != ? AND al.genre = ? ORDER BY al.year DESC LIMIT 6`)
      .all(row.artist_id, row.genre).map(mapAlbum),
  });
}));

const ARTIST_SELECT = `
  SELECT a.*,
    (SELECT COUNT(*) FROM tracks t WHERE t.artist_id = a.id) AS track_count,
    (SELECT COUNT(*) FROM albums al WHERE al.artist_id = a.id) AS album_count
  FROM artists a
`;

router.get('/artists', asyncHandler(async (req, res) => {
  const rows = db.prepare(`${ARTIST_SELECT} WHERE a.id NOT LIKE 'artist\_upload\_%' ESCAPE '\\' OR EXISTS (SELECT 1 FROM tracks t JOIN uploads u ON u.track_id=t.id WHERE t.artist_id=a.id AND (u.is_public=1 OR t.owner_id=?)) ORDER BY album_count DESC, a.name ASC`).all(req.user?.id||null);
  res.json({
    artists: rows.map((r) => ({ ...mapArtist(r), trackCount: r.track_count, albumCount: r.album_count })),
  });
}));

router.get('/artists/:id', asyncHandler(async (req, res) => {
  const row = db.prepare(`${ARTIST_SELECT} WHERE a.id = ?`).get(req.params.id);
  if (!row || (row.id.startsWith('artist_upload_') && !db.prepare('SELECT 1 FROM tracks t JOIN uploads u ON u.track_id=t.id WHERE t.artist_id=? AND (u.is_public=1 OR t.owner_id=?)').get(row.id,req.user?.id||null))) throw notFound('Artist not found');
  const albums = db.prepare(`${ALBUM_SELECT} WHERE al.artist_id = ? ORDER BY al.year DESC`).all(row.id).map(mapAlbum);
  const tracks = db.prepare(`${TRACK_SELECT} WHERE t.artist_id = ? ORDER BY t.popularity DESC`).all(row.id).map(mapTrack).filter(t=>visibleTrack(t,req.user?.id));
  const baseGenres = new Set(mapArtist(row).genres.map(g => g.toLowerCase()));
  const similar = db.prepare(`${ARTIST_SELECT} WHERE a.id != ?`).all(row.id)
    .map((r) => ({ ...mapArtist(r), trackCount: r.track_count, albumCount: r.album_count }))
    .map(a => ({ artist: a, score: a.genres.filter(g => baseGenres.has(g.toLowerCase())).length }))
    .filter(a => a.score > 0)
    .sort((a,b) => b.score - a.score || b.artist.trackCount - a.artist.trackCount)
    .slice(0,6).map(a => a.artist);
  res.json({
    artist: { ...mapArtist(row), trackCount: row.track_count, albumCount: row.album_count },
    albums, tracks, similar,
  });
}));

/* ------------------------------------------------------------------ */
/* playlists (public read)                                            */
/* ------------------------------------------------------------------ */
router.get('/playlists/:id', asyncHandler(async (req, res) => {
  const row = db.prepare(`
    SELECT p.*, u.display_name AS owner_name,
      (SELECT COUNT(*) FROM playlist_tracks pt WHERE pt.playlist_id = p.id) AS track_count
    FROM playlists p LEFT JOIN users u ON u.id = p.owner_id WHERE p.id = ?
  `).get(req.params.id);
  if (!row) throw notFound('Playlist not found');
  if (!row.is_public && row.owner_id && row.owner_id !== req.user?.id) {
    throw notFound('Playlist not found');
  }
  res.json({
    playlist: {
      id: row.id, title: row.title, description: row.description || '',
      isPublic: !!row.is_public, isEditorial: !!row.is_editorial, accent: row.accent,
      ownerId: row.owner_id, ownerName: row.owner_name || (row.is_editorial ? 'SONORA' : 'Listener'),
      createdAt: row.created_at, updatedAt: row.updated_at,
    },
    tracks: playlistTracks(row.id).filter(t=>visibleTrack(t,req.user?.id)),
  });
}));

/* ------------------------------------------------------------------ */
/* genres                                                             */
/* ------------------------------------------------------------------ */
router.get('/genres', asyncHandler(async (_req, res) => {
  const rows = db.prepare(`
    SELECT t.genre AS name, COUNT(*) AS track_count, MIN(al.accent) AS accent
    FROM tracks t LEFT JOIN albums al ON al.id = t.album_id
    WHERE t.source != 'upload' AND t.genre IS NOT NULL AND t.genre != ''
    GROUP BY t.genre ORDER BY track_count DESC, name ASC
  `).all();
  res.json({ genres: rows.map((r) => ({ name: r.name, trackCount: r.track_count, accent: r.accent || '#B69CFF' })) });
}));

/* ------------------------------------------------------------------ */
/* similar tracks helper (genre + artist + popularity)                 */
/* ------------------------------------------------------------------ */
export function similarTracks(trackId, limit = 8) {
  const base = db.prepare('SELECT * FROM tracks WHERE id = ?').get(trackId);
  if (!base) return [];
  return db.prepare(`
    ${TRACK_SELECT}
    WHERE t.source != 'upload' AND t.id != @id
    ORDER BY
      (t.genre = @genre) * 3 +
      (t.artist_id = @artist) * 2 +
      (t.album_id = @album) * 1 +
      (t.popularity / 40.0) DESC,
      t.popularity DESC
    LIMIT @limit
  `).all({ id: trackId, genre: base.genre, artist: base.artist_id, album: base.album_id, limit }).map(mapTrack);
}

export default router;

export function visibleTrack(track, viewerId) {
 if(track.source !== 'upload') return true;
 if(track.ownerId && track.ownerId === viewerId) return true;
 return !!db.prepare('SELECT 1 FROM uploads WHERE track_id = ? AND is_public = 1').get(track.id);
}
