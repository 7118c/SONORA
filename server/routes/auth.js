import { Router } from 'express';
import { db, nowIso, uid } from '../db/index.js';
import {
  hashPassword, verifyPassword, createSession, deleteSession,
  publicUser, cookieHeader, clearCookieHeader,
} from '../auth.js';
import { asyncHandler, badRequest, unauthorized, ApiError, str, EMAIL_RE, isHexColor } from '../http.js';

const router = Router();

const AVATAR_COLORS = ['#B69CFF', '#9DE2D0', '#80B7FF', '#F29CC6', '#F0BD83', '#D4D0FF', '#A9A0F2', '#E5A7C9'];

/* ------------------------------------------------------------------ */
/* helpers                                                            */
/* ------------------------------------------------------------------ */

function validateCredentials(email, password) {
  const cleanEmail = str(email, { field: 'Email', min: 3, max: 200 }).toLowerCase();
  if (!EMAIL_RE.test(cleanEmail)) throw badRequest('Enter a valid email address');
  if (typeof password !== 'string' || password.length < 8) {
    throw badRequest('Password must be at least 8 characters');
  }
  if (password.length > 200) throw badRequest('Password is too long');
  return { email: cleanEmail, password };
}

function ensurePreferences(userId) {
  db.prepare(`INSERT INTO preferences (user_id, updated_at) VALUES (?, ?) ON CONFLICT(user_id) DO NOTHING`)
    .run(userId, nowIso());
}

/* ------------------------------------------------------------------ */
/* POST /api/auth/signup                                              */
/* ------------------------------------------------------------------ */
router.post('/signup', asyncHandler(async (req, res) => {
  const { email, password } = validateCredentials(req.body?.email, req.body?.password);
  const displayName = str(req.body?.displayName, { field: 'Display name', min: 2, max: 40, optional: true })
    || email.split('@')[0].slice(0, 40);

  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
  if (existing) throw new ApiError(409, 'An account with that email already exists');

  const id = uid('usr_');
  const color = AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)];
  db.prepare(`INSERT INTO users (id, email, display_name, password_hash, avatar_color, role, created_at)
              VALUES (?,?,?,?,?,?,?)`)
    .run(id, email, displayName, hashPassword(password), color, 'user', nowIso());
  ensurePreferences(id);

  const { token, expiresAt } = createSession(id, req.headers['user-agent']);
  const row = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
  res.setHeader('Set-Cookie', cookieHeader(token));
  res.status(201).json({ user: publicUser(row), token, expiresAt });
}));

/* ------------------------------------------------------------------ */
/* POST /api/auth/login                                               */
/* ------------------------------------------------------------------ */
router.post('/login', asyncHandler(async (req, res) => {
  const { email, password } = validateCredentials(req.body?.email, req.body?.password);
  const row = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  if (!row || !verifyPassword(password, row.password_hash)) {
    throw new ApiError(401, 'Incorrect email or password');
  }
  ensurePreferences(row.id);
  const { token, expiresAt } = createSession(row.id, req.headers['user-agent']);
  res.setHeader('Set-Cookie', cookieHeader(token));
  res.json({ user: publicUser(row), token, expiresAt });
}));

/* ------------------------------------------------------------------ */
/* POST /api/auth/logout                                              */
/* ------------------------------------------------------------------ */
router.post('/logout', asyncHandler(async (req, res) => {
  deleteSession(req.sessionToken);
  res.setHeader('Set-Cookie', clearCookieHeader());
  res.json({ ok: true });
}));

/* ------------------------------------------------------------------ */
/* GET /api/auth/me                                                   */
/* ------------------------------------------------------------------ */
router.get('/me', asyncHandler(async (req, res) => {
  if (!req.user) return res.json({ user: null });
  res.json({ user: req.user });
}));

/* ------------------------------------------------------------------ */
/* PATCH /api/auth/me — display name / avatar color                   */
/* ------------------------------------------------------------------ */
router.patch('/me', asyncHandler(async (req, res) => {
  if (!req.user) throw unauthorized();
  const updates = {};
  if (req.body.displayName !== undefined) {
    updates.display_name = str(req.body.displayName, { field: 'Display name', min: 2, max: 40 });
  }
  if (req.body.avatarColor !== undefined) {
    if (!isHexColor(req.body.avatarColor)) throw badRequest('avatarColor must be a hex color');
    updates.avatar_color = req.body.avatarColor;
  }
  if (!Object.keys(updates).length) throw badRequest('Nothing to update');
  const sets = Object.keys(updates).map((k) => `${k} = ?`).join(', ');
  db.prepare(`UPDATE users SET ${sets} WHERE id = ?`).run(...Object.values(updates), req.user.id);
  res.json({ user: publicUser(db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id)) });
}));

/* ------------------------------------------------------------------ */
/* POST /api/auth/password                                            */
/* ------------------------------------------------------------------ */
router.post('/password', asyncHandler(async (req, res) => {
  if (!req.user) throw unauthorized();
  const { currentPassword, newPassword } = req.body || {};
  const row = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
  if (!verifyPassword(String(currentPassword || ''), row.password_hash)) {
    throw badRequest('Current password is incorrect');
  }
  if (typeof newPassword !== 'string' || newPassword.length < 8) {
    throw badRequest('New password must be at least 8 characters');
  }
  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashPassword(newPassword), req.user.id);
  // invalidate every other session
  db.prepare('DELETE FROM sessions WHERE user_id = ?').run(req.user.id);
  const { token } = createSession(req.user.id, req.headers['user-agent']);
  res.setHeader('Set-Cookie', cookieHeader(token));
  res.json({ ok: true, token });
}));

export default router;
