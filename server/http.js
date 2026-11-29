import { readCookie, userFromToken, publicUser, SESSION_COOKIE } from './auth.js';

export class ApiError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

export const badRequest = (msg, details) => new ApiError(400, msg, details);
export const unauthorized = (msg = 'Sign in to continue') => new ApiError(401, msg);
export const forbidden = (msg = 'Not allowed') => new ApiError(403, msg);
export const notFound = (msg = 'Not found') => new ApiError(404, msg);

export const asyncHandler = (fn) => (req, res, next) => {
  Promise.resolve(fn(req, res, next)).catch(next);
};

/** Attaches req.user when a valid session cookie/header is present. */
export function attachUser(req, _res, next) {
  const header = req.headers.authorization;
  const bearer = header && header.startsWith('Bearer ') ? header.slice(7) : null;
  const token = bearer || readCookie(req, SESSION_COOKIE);
  const row = userFromToken(token);
  req.user = row ? publicUser(row) : null;
  req.sessionToken = token || null;
  next();
}

export function requireAuth(req, _res, next) {
  if (!req.user) return next(unauthorized());
  next();
}

/* ------------------------------------------------------------------ */
/* validation helpers                                                 */
/* ------------------------------------------------------------------ */

export function str(value, { field = 'value', min = 1, max = 500, optional = false } = {}) {
  if (value == null || value === '') {
    if (optional) return null;
    throw badRequest(`${field} is required`);
  }
  if (typeof value !== 'string') throw badRequest(`${field} must be text`);
  const trimmed = value.trim();
  if (trimmed.length < min) throw badRequest(`${field} must be at least ${min} characters`);
  if (trimmed.length > max) throw badRequest(`${field} must be at most ${max} characters`);
  return trimmed;
}

export function oneOf(value, allowed, field = 'value', fallback = null) {
  if (value == null) return fallback;
  if (!allowed.includes(value)) throw badRequest(`${field} must be one of: ${allowed.join(', ')}`);
  return value;
}

export function bool(value, fallback = false) {
  if (value == null) return fallback;
  if (typeof value === 'boolean') return value;
  if (value === 'true' || value === 1 || value === '1') return true;
  if (value === 'false' || value === 0 || value === '0') return false;
  return fallback;
}

export function int(value, { field = 'value', min = -Infinity, max = Infinity, fallback = null } = {}) {
  if (value == null || value === '') return fallback;
  const n = Number(value);
  if (!Number.isFinite(n)) throw badRequest(`${field} must be a number`);
  const i = Math.trunc(n);
  if (i < min || i > max) throw badRequest(`${field} must be between ${min} and ${max}`);
  return i;
}

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i;

export function isHexColor(value) {
  return typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);
}

export function paginate(query) {
  const limit = int(query.limit, { field: 'limit', min: 1, max: 200, fallback: 50 });
  const offset = int(query.offset, { field: 'offset', min: 0, max: 100000, fallback: 0 });
  return { limit, offset };
}
