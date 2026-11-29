import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.js';
import { db } from './db/index.js';
import { seed } from './scripts/seed.js';
import { purgeSessions } from './auth.js';
import { attachUser, ApiError } from './http.js';

import authRoutes from './routes/auth.js';
import catalogRoutes from './routes/catalog.js';
import searchRoutes from './routes/search.js';
import libraryRoutes from './routes/library.js';
import playlistRoutes from './routes/playlists.js';
import discoverRoutes from './routes/discover.js';
import uploadRoutes from './routes/uploads.js';
import providerRoutes from './routes/providers.js';

const app = express();
app.disable('x-powered-by');
app.use((_req, res, next) => { res.setHeader('X-Content-Type-Options', 'nosniff'); next(); });
app.set('trust proxy', 1);

app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: false, limit: '1mb' }));
// Browser requests using cookies must be same-origin; non-browser bearer API clients remain supported.
app.use('/api', (req, res, next) => {
 if (['GET','HEAD','OPTIONS'].includes(req.method)) return next();
 const origin=req.headers.origin;
 if (origin) { try { if(new URL(origin).host !== req.get('host')) return res.status(403).json({error:'Cross-origin request blocked'}); } catch {return res.status(403).json({error:'Invalid origin'});} }
 if (req.headers['sec-fetch-site']==='cross-site') return res.status(403).json({error:'Cross-origin request blocked'});
 next();
});
const attempts = new Map();
app.use('/api/auth', (req,res,next)=>{
 if(!['/login','/signup'].includes(req.path)||req.method!=='POST')return next();
 const now=Date.now(), key=req.ip; const a=(attempts.get(key)||[]).filter(t=>now-t<15*60*1000);
 if(a.length>=30)return res.status(429).json({error:'Too many attempts. Try again later.'}); a.push(now);attempts.set(key,a);if(attempts.size>10000)attempts.delete(attempts.keys().next().value);next();
});

/* ---------------------------- media ------------------------------- */
const mediaOptions = {
  maxAge: '1h',
  setHeaders(res, filePath) {
    if (filePath.startsWith(config.uploadDir + path.sep)) res.setHeader('Cache-Control', 'private, no-store');
    if (filePath.endsWith('.wav') || filePath.endsWith('.mp3')) {
      res.setHeader('Accept-Ranges', 'bytes');
    }
  },
};
app.use('/media/uploads', attachUser, (req,res,next) => {
 const filename = path.basename(req.path);
 const row = db.prepare('SELECT user_id, is_public FROM uploads WHERE filename = ?').get(filename);
 if (!row || (!row.is_public && row.user_id !== req.user?.id)) return res.status(404).end();
 res.setHeader('Cache-Control', row.is_public ? 'public, max-age=3600' : 'private, no-store');
 next();
}, express.static(config.uploadDir, mediaOptions));
app.use('/media/audio', express.static(config.audioDir, mediaOptions));
app.use('/media', (_req,res)=>res.status(404).end());

/* ---------------------------- api --------------------------------- */
app.use('/api', attachUser);
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'sonora-api', version: '1.0.0', time: new Date().toISOString() });
});
app.use('/api/auth', authRoutes);
app.use('/api/providers', providerRoutes);
app.use('/api', catalogRoutes);
app.use('/api/search', searchRoutes);
app.use('/api', libraryRoutes);
app.use('/api/playlists', playlistRoutes);
app.use('/api/discover', discoverRoutes);
app.use('/api/uploads', uploadRoutes);

app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'Unknown API endpoint' });
});

/* --------------------------- frontend ----------------------------- */
if (fs.existsSync(config.clientDir)) {
  app.use(express.static(config.clientDir, { maxAge: '1h', index: false }));
  app.get(/.*/, (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/media')) return next();
    res.sendFile(path.join(config.clientDir, 'index.html'));
  });
} else {
  app.get('/', (_req, res) => {
    res.status(200).type('html').send(`
      <html><body style="font-family:system-ui;background:#0b0f0d;color:#e5e7eb;padding:40px">
      <h1 style="color:#B69CFF">SONORA API</h1>
      <p>The API is running, but the client build was not found at <code>client/dist</code>.</p>
      <p>Run <code>npm run build</code> in the project root, or use <code>npm run dev</code> for the Vite dev server.</p>
      <p>Health check: <a style="color:#B69CFF" href="/api/health">/api/health</a></p>
      </body></html>`);
  });
}

/* --------------------------- errors ------------------------------- */
app.use((err, req, res, _next) => {
  if (err instanceof ApiError) {
    return res.status(err.status).json({ error: err.message, details: err.details });
  }
  if (err?.type === 'entity.too.large') {
    return res.status(413).json({ error: 'Request body too large' });
  }
  if (err?.code === 'SQLITE_CONSTRAINT_UNIQUE' || err?.code === 'SQLITE_CONSTRAINT') {
    return res.status(409).json({ error: 'That change conflicts with existing data' });
  }
  console.error(`[api] ${req.method} ${req.originalUrl}`, err);
  res.status(500).json({ error: 'Unexpected server error' });
});

/* ---------------------------- boot -------------------------------- */
const seedResult = seed();
purgeSessions();
setInterval(() => purgeSessions(), 6 * 3600 * 1000).unref();

const server = app.listen(config.port, config.host, () => {
  console.log(`\n  SONORA api  →  http://localhost:${config.port}`);
  console.log(`  tracks: ${JSON.stringify(seedResult)}`);
  console.log(`  media:  ${config.mediaDir}`);
  console.log(`  client: ${fs.existsSync(config.clientDir) ? 'built (client/dist)' : 'not built — use Vite dev server'}\n`);
});

process.on('SIGTERM', () => server.close(() => process.exit(0)));
process.on('SIGINT', () => server.close(() => process.exit(0)));

export { app };
