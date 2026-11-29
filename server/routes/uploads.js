import { Router } from 'express';
import multer from 'multer';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { db, nowIso, uid, mapTrack, TRACK_SELECT } from '../db/index.js';
import { config } from '../config.js';
import { asyncHandler, requireAuth, badRequest, notFound, forbidden, str, int, oneOf } from '../http.js';

const router = Router();
router.use(requireAuth);

const ALLOWED = new Map([
  ['audio/mpeg', '.mp3'],
  ['audio/mp3', '.mp3'],
  ['audio/wav', '.wav'],
  ['audio/x-wav', '.wav'],
  ['audio/wave', '.wav'],
  ['audio/ogg', '.ogg'],
  ['audio/webm', '.webm'],
  ['audio/mp4', '.m4a'],
  ['audio/x-m4a', '.m4a'],
  ['audio/aac', '.aac'],
  ['audio/flac', '.flac'],
  ['audio/x-flac', '.flac'],
]);

const storage = multer.diskStorage({
  destination(_req, _file, cb) {
    fs.mkdirSync(config.uploadDir, { recursive: true });
    cb(null, config.uploadDir);
  },
  filename(req, file, cb) {
    const ext = ALLOWED.get(file.mimetype) || path.extname(file.originalname).toLowerCase() || '.bin';
    const safe = `${req.user.id.slice(0, 12)}-${Date.now()}-${crypto.randomBytes(4).toString('hex')}${ext}`;
    cb(null, safe);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: config.maxUploadMb * 1024 * 1024, files: 1 },
  fileFilter(_req, file, cb) {
    const ext = path.extname(file.originalname).toLowerCase();
    const audioExt = ['.mp3', '.wav', '.ogg', '.m4a', '.aac', '.flac', '.webm'];
    if (ALLOWED.has(file.mimetype) || (file.mimetype.startsWith('audio/') && audioExt.includes(ext))) {
      return cb(null, true);
    }
    cb(badRequest('Only audio files (mp3, wav, ogg, m4a, aac, flac) can be uploaded'));
  },
});

const UPLOAD_ARTIST_NAME = 'Your Uploads';

function uploaderArtist(userId, displayName) {
  const id = `artist_upload_${userId}`;
  db.prepare(`INSERT INTO artists (id, name, bio, genres, accent, created_at) VALUES (?,?,?,?,?,?)
              ON CONFLICT(id) DO UPDATE SET name = excluded.name`)
    .run(id, displayName || UPLOAD_ARTIST_NAME, 'Private audio uploaded to SONORA.', '["Uploads"]', '#64748b', nowIso());
  return id;
}

/* ------------------------------------------------------------------ */
/* POST /api/uploads                                                  */
/* ------------------------------------------------------------------ */
router.post('/', (req, res, next) => {
  upload.single('audio')(req, res, (err) => {
    if (err) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return next(badRequest(`File is larger than ${config.maxUploadMb}MB`));
      }
      return next(err);
    }
    next();
  });
}, asyncHandler(async (req, res) => {
  if (!req.file) throw badRequest('No audio file received');
  try {
  // Verify file signatures as well as the claimed MIME; reject spoofed HTML/scripts.
  const fd = fs.openSync(req.file.path, 'r'); const bytes = Buffer.alloc(16); fs.readSync(fd, bytes, 0, 16, 0); fs.closeSync(fd);
  const ascii = bytes.toString('ascii');
  const valid = ascii.startsWith('RIFF') && ascii.slice(8,12)==='WAVE' || ascii.startsWith('ID3') || (bytes[0]===0xff && (bytes[1]&0xe0)===0xe0) || ascii.startsWith('OggS') || ascii.startsWith('fLaC') || ascii.slice(4,8)==='ftyp' || bytes.subarray(0,4).equals(Buffer.from([0x1a,0x45,0xdf,0xa3]));
  if (!valid) throw badRequest('File content is not a supported audio format');
  const title = str(req.body?.title, { field: 'Title', min: 1, max: 120, optional: true })
    || path.parse(req.file.originalname).name.slice(0, 120).replace(/[_-]+/g, ' ');
  const artistName = str(req.body?.artist, { field: 'Artist', min: 1, max: 80, optional: true });
  const genre = str(req.body?.genre, { field: 'Genre', max: 40, optional: true }) || 'Uploads';
  // Duration comes from the client's <audio> metadata; sanity-checked server side.
  const declaredMs = int(req.body?.durationMs, { field: 'durationMs', min: 1000, max: 3_600_000, fallback: 0 }) || 0;

  const trackId = uid('trk_');
  const artistId = uploaderArtist(req.user.id, artistName || req.user.displayName);
  const audioUrl = `/media/uploads/${req.file.filename}`;

  // Keep the catalog row and its privacy/ownership metadata in one atomic write.
  // Otherwise a failed uploads insert could leave an orphaned playable catalog row.
  const track = db.transaction(() => {
    db.prepare(`INSERT INTO tracks (id, title, artist_id, album_id, duration_ms, genre, release_date, audio_url,
                artwork_url, track_number, popularity, lyrics, source, owner_id, created_at)
                VALUES (?,?,?,NULL,?,?,?,?,NULL,1,0,NULL,'upload',?,?)`)
      .run(trackId, title, artistId, declaredMs || 180000, genre, nowIso().slice(0, 10), audioUrl, req.user.id, nowIso());

    db.prepare(`INSERT INTO uploads (id, user_id, track_id, filename, mime, bytes, created_at) VALUES (?,?,?,?,?,?,?)`)
      .run(uid('up_'), req.user.id, trackId, req.file.filename, req.file.mimetype, req.file.size, nowIso());

    return db.prepare(`${TRACK_SELECT} WHERE t.id = ?`).get(trackId);
  })();
  res.status(201).json({ track: mapTrack(track) });
  } catch (err) { try { fs.unlinkSync(req.file.path); } catch {} throw err; }
}));

/* ------------------------------------------------------------------ */
/* GET /api/uploads                                                   */
/* ------------------------------------------------------------------ */
router.get('/', asyncHandler(async (req, res) => {
  const rows = db.prepare(`${TRACK_SELECT} WHERE t.source = 'upload' AND t.owner_id = ? ORDER BY t.created_at DESC`)
    .all(req.user.id);
  res.json({ tracks: rows.map(r => ({...mapTrack(r), isPublic: !!db.prepare('SELECT is_public FROM uploads WHERE track_id = ?').get(r.id)?.is_public})) });
}));

/* ------------------------------------------------------------------ */
/* PATCH /api/uploads/:trackId — rename / fix duration                */
/* ------------------------------------------------------------------ */
router.patch('/:trackId', asyncHandler(async (req, res) => {
  const track = db.prepare('SELECT * FROM tracks WHERE id = ?').get(req.params.trackId);
  if (!track) throw notFound('Upload not found');
  if (track.owner_id !== req.user.id) throw forbidden();
  if (req.body.isPublic !== undefined) {
    if (typeof req.body.isPublic !== 'boolean') throw badRequest('isPublic must be boolean');
    db.prepare('UPDATE uploads SET is_public = ? WHERE track_id = ?').run(req.body.isPublic ? 1 : 0, track.id);
  }
  const sets = [];
  const params = [];
  if (req.body.title !== undefined) {
    sets.push('title = ?');
    params.push(str(req.body.title, { field: 'Title', min: 1, max: 120 }));
  }
  if (req.body.durationMs !== undefined) {
    sets.push('duration_ms = ?');
    params.push(int(req.body.durationMs, { field: 'durationMs', min: 1000, max: 3_600_000 }));
  }
  if (!sets.length && req.body.isPublic === undefined) throw badRequest('Nothing to update');
  if (!sets.length) return res.json({track: mapTrack(db.prepare(`${TRACK_SELECT} WHERE t.id = ?`).get(req.params.trackId))});
  params.push(req.params.trackId);
  db.prepare(`UPDATE tracks SET ${sets.join(', ')} WHERE id = ?`).run(...params);
  res.json({ track: mapTrack(db.prepare(`${TRACK_SELECT} WHERE t.id = ?`).get(req.params.trackId)) });
}));

/* ------------------------------------------------------------------ */
/* DELETE /api/uploads/:trackId                                       */
/* ------------------------------------------------------------------ */
router.delete('/:trackId', asyncHandler(async (req, res) => {
  const track = db.prepare('SELECT * FROM tracks WHERE id = ?').get(req.params.trackId);
  if (!track) throw notFound('Upload not found');
  if (track.owner_id !== req.user.id) throw forbidden();
  const file = db.prepare('SELECT filename FROM uploads WHERE track_id = ?').get(track.id);
  db.prepare('DELETE FROM tracks WHERE id = ?').run(track.id);
  if (file) {
    const p = path.join(config.uploadDir, file.filename);
    fs.promises.unlink(p).catch(() => {});
  }
  res.json({ ok: true, id: track.id });
}));

export default router;
