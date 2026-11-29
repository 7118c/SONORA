import { Router } from 'express';
import { visibleTrack } from './catalog.js';
import { db, nowIso, uid, mapPlaylist, playlistTracks, PLAYLIST_SELECT } from '../db/index.js';
import {
  asyncHandler, requireAuth, unauthorized, forbidden, notFound, badRequest,
  str, bool, int, isHexColor,
} from '../http.js';

const router = Router();
router.use(requireAuth);

function ownedPlaylist(id, userId) {
  const row = db.prepare(`${PLAYLIST_SELECT} WHERE p.id = ?`).get(id);
  if (!row) throw notFound('Playlist not found');
  if (row.owner_id !== userId) {
    throw row.is_editorial ? forbidden('Editorial playlists cannot be modified') : forbidden('You do not own this playlist');
  }
  return row;
}

function renumber(playlistId) {
  const rows = db.prepare('SELECT id FROM playlist_tracks WHERE playlist_id = ? ORDER BY position ASC, added_at ASC')
    .all(playlistId);
  const stmt = db.prepare('UPDATE playlist_tracks SET position = ? WHERE id = ?');
  rows.forEach((r, i) => stmt.run(i + 1, r.id));
}

function touch(playlistId) {
  db.prepare('UPDATE playlists SET updated_at = ? WHERE id = ?').run(nowIso(), playlistId);
}

/* ------------------------------------------------------------------ */
/* GET /api/playlists — my playlists (+ editorial when ?scope=all)     */
/* ------------------------------------------------------------------ */
router.get('/', asyncHandler(async (req, res) => {
  const mine = db.prepare(`${PLAYLIST_SELECT} WHERE p.owner_id = ? ORDER BY p.updated_at DESC`).all(req.user.id);
  const out = { playlists: mine.map((r) => mapPlaylist(r)) };
  if (bool(req.query.includeEditorial, false)) {
    out.editorial = db.prepare(`${PLAYLIST_SELECT} WHERE p.is_editorial = 1 ORDER BY p.title`).all().map((r) => mapPlaylist(r));
  }
  res.json(out);
}));

/* ------------------------------------------------------------------ */
/* POST /api/playlists                                                */
/* ------------------------------------------------------------------ */
router.post('/', asyncHandler(async (req, res) => {
  const title = str(req.body?.title, { field: 'Playlist name', min: 1, max: 80 });
  const description = str(req.body?.description, { field: 'Description', max: 300, optional: true }) || '';
  const accent = req.body?.accent && isHexColor(req.body.accent) ? req.body.accent : '#B69CFF';
  const isPublic = bool(req.body?.isPublic, true);
  const id = uid('pl_');
  db.prepare(`INSERT INTO playlists (id, owner_id, title, description, is_public, is_editorial, accent, created_at, updated_at)
              VALUES (?,?,?,?,?,0,?,?,?)`)
    .run(id, req.user.id, title, description, isPublic ? 1 : 0, accent, nowIso(), nowIso());
  const row = db.prepare(`${PLAYLIST_SELECT} WHERE p.id = ?`).get(id);
  res.status(201).json({ playlist: mapPlaylist(row, []) });
}));

/* ------------------------------------------------------------------ */
/* PATCH /api/playlists/:id                                           */
/* ------------------------------------------------------------------ */
router.patch('/:id', asyncHandler(async (req, res) => {
  ownedPlaylist(req.params.id, req.user.id);
  const sets = [];
  const params = [];
  if (req.body.title !== undefined) {
    sets.push('title = ?');
    params.push(str(req.body.title, { field: 'Playlist name', min: 1, max: 80 }));
  }
  if (req.body.description !== undefined) {
    sets.push('description = ?');
    params.push(str(req.body.description, { field: 'Description', max: 300, optional: true }) || '');
  }
  if (req.body.isPublic !== undefined) {
    sets.push('is_public = ?');
    params.push(bool(req.body.isPublic, true) ? 1 : 0);
  }
  if (req.body.accent !== undefined) {
    if (!isHexColor(req.body.accent)) throw badRequest('accent must be a hex color');
    sets.push('accent = ?');
    params.push(req.body.accent);
  }
  if (!sets.length) throw badRequest('Nothing to update');
  sets.push('updated_at = ?');
  params.push(nowIso(), req.params.id);
  db.prepare(`UPDATE playlists SET ${sets.join(', ')} WHERE id = ?`).run(...params);
  res.json({ playlist: mapPlaylist(db.prepare(`${PLAYLIST_SELECT} WHERE p.id = ?`).get(req.params.id), playlistTracks(req.params.id)) });
}));

/* ------------------------------------------------------------------ */
/* DELETE /api/playlists/:id                                          */
/* ------------------------------------------------------------------ */
router.delete('/:id', asyncHandler(async (req, res) => {
  ownedPlaylist(req.params.id, req.user.id);
  db.prepare('DELETE FROM playlists WHERE id = ?').run(req.params.id);
  res.json({ ok: true, id: req.params.id });
}));

/* ------------------------------------------------------------------ */
/* POST /api/playlists/:id/tracks  { trackIds: [] | trackId }         */
/* ------------------------------------------------------------------ */
router.post('/:id/tracks', asyncHandler(async (req, res) => {
  ownedPlaylist(req.params.id, req.user.id);
  const raw = req.body?.trackIds ?? (req.body?.trackId ? [req.body.trackId] : null);
  if (!Array.isArray(raw) || raw.length === 0) throw badRequest('trackIds is required');
  if (raw.length > 200) throw badRequest('Too many tracks at once');

  const insert = db.prepare(`INSERT INTO playlist_tracks (id, playlist_id, track_id, position, added_at, added_by)
                             VALUES (?,?,?,?,?,?)`);
  const maxRow = db.prepare('SELECT COALESCE(MAX(position), 0) AS max FROM playlist_tracks WHERE playlist_id = ?')
    .get(req.params.id);
  let position = maxRow.max;
  let added = 0;
  let skipped = 0;

  db.transaction(() => {
    for (const rawId of raw) {
      if (typeof rawId !== 'string') { skipped++; continue; }
      const track = db.prepare('SELECT id, source, owner_id FROM tracks WHERE id = ?').get(rawId);
      if (!track || !visibleTrack({id:track.id,source:track.source,ownerId:track.owner_id},req.user.id)) { skipped++; continue; }
      const dupe = db.prepare('SELECT id FROM playlist_tracks WHERE playlist_id = ? AND track_id = ?')
        .get(req.params.id, track.id);
      if (dupe) { skipped++; continue; }
      position += 1;
      insert.run(uid('pt_'), req.params.id, track.id, position, nowIso(), req.user.id);
      added++;
    }
    if (added) touch(req.params.id);
  })();

  res.status(201).json({
    added, skipped,
    playlist: mapPlaylist(db.prepare(`${PLAYLIST_SELECT} WHERE p.id = ?`).get(req.params.id), playlistTracks(req.params.id)),
  });
}));

/* ------------------------------------------------------------------ */
/* DELETE /api/playlists/:id/tracks/:trackId                          */
/* ------------------------------------------------------------------ */
router.delete('/:id/tracks/:trackId', asyncHandler(async (req, res) => {
  ownedPlaylist(req.params.id, req.user.id);
  const res1 = db.prepare('DELETE FROM playlist_tracks WHERE playlist_id = ? AND track_id = ?')
    .run(req.params.id, req.params.trackId);
  if (!res1.changes) throw notFound('Track is not in this playlist');
  renumber(req.params.id);
  touch(req.params.id);
  res.json({ ok: true, playlist: mapPlaylist(db.prepare(`${PLAYLIST_SELECT} WHERE p.id = ?`).get(req.params.id), playlistTracks(req.params.id)) });
}));

/* ------------------------------------------------------------------ */
/* PUT /api/playlists/:id/reorder  { trackIds: [...] }                */
/* ------------------------------------------------------------------ */
router.put('/:id/reorder', asyncHandler(async (req, res) => {
  ownedPlaylist(req.params.id, req.user.id);
  const order = req.body?.trackIds;
  if (!Array.isArray(order) || order.length === 0) throw badRequest('trackIds array is required');
  const existing = db.prepare('SELECT track_id FROM playlist_tracks WHERE playlist_id = ?').all(req.params.id)
    .map((r) => r.track_id);
  const sameSet = existing.length === order.length && new Set(order).size === order.length
    && order.every((id) => existing.includes(id));
  if (!sameSet) throw badRequest('Reorder must contain exactly the playlist tracks');

  const stmt = db.prepare('UPDATE playlist_tracks SET position = ? WHERE playlist_id = ? AND track_id = ?');
  db.transaction(() => {
    order.forEach((trackId, i) => stmt.run(i + 1, req.params.id, trackId));
    touch(req.params.id);
  })();
  res.json({ playlist: mapPlaylist(db.prepare(`${PLAYLIST_SELECT} WHERE p.id = ?`).get(req.params.id), playlistTracks(req.params.id)) });
}));

/* ------------------------------------------------------------------ */
/* PATCH /api/playlists/:id/tracks/:trackId — duplicate track         */
/* ------------------------------------------------------------------ */
router.post('/:id/duplicate', asyncHandler(async (req, res) => {
  const source = db.prepare(`${PLAYLIST_SELECT} WHERE p.id = ?`).get(req.params.id);
  if (!source || (!source.is_public && source.owner_id !== req.user.id)) throw notFound('Playlist not found');
  const newId = uid('pl_');
  db.transaction(() => {
    db.prepare(`INSERT INTO playlists (id, owner_id, title, description, is_public, is_editorial, accent, created_at, updated_at)
                VALUES (?,?,?,?,0,?,?,?,?)`)
      .run(newId, req.user.id, `${source.title} (copy)`, source.description, source.is_public, source.accent, nowIso(), nowIso());
    const tracks = playlistTracks(req.params.id).filter(t=>visibleTrack(t,req.user.id));
    const insert = db.prepare('INSERT INTO playlist_tracks (id, playlist_id, track_id, position, added_at, added_by) VALUES (?,?,?,?,?,?)');
    tracks.forEach((t, i) => insert.run(uid('pt_'), newId, t.id, i + 1, nowIso(), req.user.id));
  })();
  res.status(201).json({ playlist: mapPlaylist(db.prepare(`${PLAYLIST_SELECT} WHERE p.id = ?`).get(newId), []) });
}));

export default router;
