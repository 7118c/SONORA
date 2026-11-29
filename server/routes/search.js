import { Router } from 'express';
import { db, TRACK_SELECT, mapTrack, mapAlbum, mapArtist } from '../db/index.js';
import { asyncHandler, str, oneOf, badRequest } from '../http.js';

const router = Router();

const like = (term) => `%${term.replace(/[%_]/g, (m) => '\\' + m)}%`;

function searchTracks(term, limit, opts = {}) {
  const where = ["t.source != 'upload'", '(t.title LIKE @q ESCAPE \'\\\' OR a.name LIKE @q ESCAPE \'\\\' OR al.title LIKE @q ESCAPE \'\\\' OR t.genre LIKE @q ESCAPE \'\\\')'];
  if (opts.genre) where.push('t.genre = @genre');
  if (opts.localOnly) where.push("t.source != 'audius'");
  const rows = db.prepare(`
    ${TRACK_SELECT}
    WHERE ${where.join(' AND ')}
    ORDER BY
      CASE WHEN LOWER(t.title) = LOWER(@exact) THEN 0
           WHEN LOWER(t.title) LIKE LOWER(@prefix) THEN 1
           WHEN LOWER(a.name) = LOWER(@exact) THEN 2
           ELSE 3 END,
      t.popularity DESC
    LIMIT @limit OFFSET @offset
  `).all({ q: like(term), exact: term, prefix: `${term}%`, genre: opts.genre || null, limit, offset: opts.offset || 0 });
  return rows.map(mapTrack);
}

function searchArtists(term, limit, offset = 0, localOnly = false) {
  return db.prepare(`
    SELECT a.*, (SELECT COUNT(*) FROM tracks t WHERE t.artist_id = a.id) AS track_count
    FROM artists a WHERE a.id NOT LIKE 'artist\_upload\_%' ESCAPE '\\' AND (@localOnly = 0 OR substr(a.id, 1, 7) != 'audius_') AND (a.name LIKE @q ESCAPE '\\' OR a.genres LIKE @q ESCAPE '\\')
    ORDER BY (LOWER(a.name) LIKE LOWER(@prefix)) DESC, track_count DESC
    LIMIT @limit OFFSET @offset
  `).all({ q: like(term), prefix: `${term}%`, limit, offset, localOnly: localOnly ? 1 : 0 })
    .map((r) => ({ ...mapArtist(r), trackCount: r.track_count }));
}

function searchAlbums(term, limit, offset = 0) {
  return db.prepare(`
    SELECT al.*, a.name AS artist_name, a.accent AS artist_accent,
      (SELECT COUNT(*) FROM tracks t WHERE t.album_id = al.id) AS track_count
    FROM albums al JOIN artists a ON a.id = al.artist_id
    WHERE al.title LIKE @q ESCAPE '\\' OR a.name LIKE @q ESCAPE '\\'
    ORDER BY (LOWER(al.title) LIKE LOWER(@prefix)) DESC, al.year DESC
    LIMIT @limit OFFSET @offset
  `).all({ q: like(term), prefix: `${term}%`, limit, offset }).map(mapAlbum);
}

function searchPlaylists(term, limit, viewer = null, offset = 0) {
  return db.prepare(`
    SELECT p.*, u.display_name AS owner_name,
      (SELECT COUNT(*) FROM playlist_tracks pt WHERE pt.playlist_id = p.id) AS track_count
    FROM playlists p LEFT JOIN users u ON u.id = p.owner_id
    WHERE (p.is_public = 1 OR p.owner_id = @viewer)
      AND (p.title LIKE @q ESCAPE '\\' OR p.description LIKE @q ESCAPE '\\')
    ORDER BY p.is_editorial DESC, track_count DESC
    LIMIT @limit OFFSET @offset
  `).all({ q: like(term), limit, viewer, offset }).map((r) => ({
    id: r.id, title: r.title, description: r.description || '', accent: r.accent,
    isPublic: !!r.is_public, isEditorial: !!r.is_editorial, ownerName: r.owner_name || (r.is_editorial ? 'SONORA' : null),
    trackCount: r.track_count,
  }));
}


function searchGenres(term, limit) {
  return db.prepare(`
    SELECT t.genre AS name, COUNT(*) AS track_count
    FROM tracks t WHERE t.source != 'upload' AND t.genre LIKE @q ESCAPE '\\'
    GROUP BY t.genre ORDER BY track_count DESC LIMIT @limit
  `).all({ q: like(term), limit }).map((r) => ({ name: r.name, trackCount: r.track_count }));
}


export function searchLocal(q, type='all', limit=20, offset=0, viewer=null) {
 const out={provider:'local',tracks:[],artists:[],albums:[],playlists:[],offset,limit,hasMore:false,errors:[]};
 if(type==='all'||type==='tracks')out.tracks=searchTracks(q,limit,{offset,localOnly:true});
 if(type==='all'||type==='artists')out.artists=searchArtists(q,limit,offset,true);
 if(type==='all'||type==='albums')out.albums=searchAlbums(q,limit,offset);
 if(type==='all'||type==='playlists')out.playlists=searchPlaylists(q,limit,viewer,offset);
 out.hasMore=[out.tracks,out.artists,out.albums,out.playlists].some(a=>a.length===limit);
 return out;
}

/** GET /api/search?q=&type=&genre=&limit= */
router.get('/', asyncHandler(async (req, res) => {
  const q = str(req.query.q, { field: 'q', min: 1, max: 100, optional: true });
  const type = oneOf(req.query.type, ['all', 'tracks', 'artists', 'albums', 'playlists', 'genres'], 'type', 'all');
  const limit = Math.min(Number(req.query.limit) || 20, 50);
  const genre = req.query.genre ? String(req.query.genre) : null;
  if (!q) return res.json({ query: '', tracks: [], artists: [], albums: [], playlists: [], genres: [], total: 0 });

  const result = { query: q };
  if (type === 'all' || type === 'tracks') result.tracks = searchTracks(q, limit, { genre });
  if (type === 'all' || type === 'artists') result.artists = searchArtists(q, limit);
  if (type === 'all' || type === 'albums') result.albums = searchAlbums(q, limit);
  if (type === 'all' || type === 'playlists') result.playlists = searchPlaylists(q, limit, req.user?.id || null);
  if (type === 'all' || type === 'genres') result.genres = searchGenres(q, 6);
  result.total = ['tracks', 'artists', 'albums', 'playlists', 'genres']
    .reduce((sum, k) => sum + (result[k]?.length || 0), 0);
  res.json(result);
}));

/** GET /api/search/suggest?q= — lightweight live suggestions */
router.get('/suggest', asyncHandler(async (req, res) => {
  const q = str(req.query.q, { field: 'q', min: 1, max: 100, optional: true });
  if (!q) return res.json({ suggestions: [] });

  const suggestions = [];
  for (const t of searchTracks(q, 4)) {
    suggestions.push({ type: 'track', id: t.id, label: t.title, sublabel: t.artist, accent: t.albumAccent || t.artistAccent });
  }
  for (const a of searchArtists(q, 2)) {
    suggestions.push({ type: 'artist', id: a.id, label: a.name, sublabel: 'Artist', accent: a.accent });
  }
  for (const al of searchAlbums(q, 2)) {
    suggestions.push({ type: 'album', id: al.id, label: al.title, sublabel: al.artistName || 'Album', accent: al.accent });
  }
  for (const p of searchPlaylists(q, 2, req.user?.id || null)) {
    suggestions.push({ type: 'playlist', id: p.id, label: p.title, sublabel: 'Playlist', accent: p.accent });
  }
  res.json({ suggestions: suggestions.slice(0, 9) });
}));

export default router;
