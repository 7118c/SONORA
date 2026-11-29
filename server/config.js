import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(__dirname, '..');

/** Minimal .env loader (no dependency needed). */
function loadEnvFile() {
  const file = path.join(ROOT, '.env');
  if (!fs.existsSync(file)) return;
  for (const raw of fs.readFileSync(file, 'utf8').split('\n')) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq < 0) continue;
    const key = line.slice(0, eq).trim();
    let val = line.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (process.env[key] === undefined) process.env[key] = val;
  }
}
loadEnvFile();

const dataDir = process.env.SONORA_DATA_DIR || path.join(ROOT, 'data');
fs.mkdirSync(dataDir, { recursive: true });

function persistentSecret() {
  if (process.env.SONORA_SECRET) return process.env.SONORA_SECRET;
  const file = path.join(dataDir, 'secret.key');
  if (fs.existsSync(file)) return fs.readFileSync(file, 'utf8').trim();
  const secret = crypto.randomBytes(32).toString('hex');
  fs.writeFileSync(file, secret, { mode: 0o600 });
  return secret;
}

export const config = {
  port: Number(process.env.PORT || 8787),
  host: process.env.HOST || '0.0.0.0',
  isProd: process.env.NODE_ENV === 'production',
  secret: persistentSecret(),
  dataDir,
  dbFile: process.env.SONORA_DB || path.join(dataDir, 'sonora.db'),
  audioDir: process.env.SONORA_AUDIO_DIR || path.join(ROOT, 'media', 'audio'),
  uploadDir: process.env.SONORA_UPLOAD_DIR || path.join(ROOT, 'media', 'uploads'),
  mediaDir: process.env.SONORA_MEDIA_DIR || path.join(ROOT, 'media'),
  clientDir: path.join(ROOT, 'client', 'dist'),
  sessionDays: 30,
  maxUploadMb: Number(process.env.SONORA_MAX_UPLOAD_MB || 25),
  supabase: {
    url: process.env.SUPABASE_URL || '',
    anonKey: process.env.SUPABASE_ANON_KEY || '',
    serviceKey: process.env.SUPABASE_SERVICE_ROLE_KEY || '',
    get configured() {
      return Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_ANON_KEY);
    },
  },
};

fs.mkdirSync(config.uploadDir, { recursive: true });

export const MEDIA_ROOT = config.mediaDir;
