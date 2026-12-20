import crypto from 'node:crypto';
import { Router, type NextFunction, type Request, type Response } from 'express';
import jwt from 'jsonwebtoken';
import { JWT_SECRET, STARTING_CASH } from './config';
import { get, run, tx } from './db';
import { HttpError, badRequest } from './http';

const COOKIE = 'baahzaar_session';
const SESSION_DAYS = 30;

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      userId?: number;
    }
  }
}

type UserRow = { id: number; email: string; name: string; password_hash: string; created_at: number; is_guest: number };

export const publicUser = (u: UserRow) => ({
  id: u.id,
  email: u.is_guest ? '' : u.email,
  name: u.name,
  createdAt: u.created_at,
  isGuest: !!u.is_guest,
});

const GUEST_PASSWORD_HASH = 'guest';
const GUEST_EMAIL_DOMAIN = 'guest.invalid';

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(password, salt, 64);
  return `scrypt:${salt.toString('hex')}:${hash.toString('hex')}`;
}

function verifyPassword(password: string, stored: string): boolean {
  const [, salt, hash] = stored.split(':');
  const expected = Buffer.from(hash, 'hex');
  const actual = crypto.scryptSync(password, Buffer.from(salt, 'hex'), expected.length);
  return crypto.timingSafeEqual(actual, expected);
}

const LEGACY_COOKIE = 'baazar_session';

export function readCookie(header: string | undefined, name = COOKIE): string | undefined {
  let legacy: string | undefined;
  for (const part of header?.split(';') ?? []) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return decodeURIComponent(v.join('='));
    if (name === COOKIE && k === LEGACY_COOKIE) legacy = decodeURIComponent(v.join('='));
  }
  // Sessions issued before the rename stay signed in until they expire.
  return legacy;
}

export function userIdFromCookie(header: string | undefined): number | null {
  const token = readCookie(header);
  if (!token) return null;
  try {
    const payload = jwt.verify(token, JWT_SECRET) as jwt.JwtPayload;
    const id = Number(payload.sub);
    return id && get('SELECT 1 FROM users WHERE id = ?', id) ? id : null;
  } catch {
    return null;
  }
}

function startSession(req: Request, res: Response, userId: number) {
  const token = jwt.sign({ sub: String(userId) }, JWT_SECRET, { expiresIn: `${SESSION_DAYS}d` });
  res.cookie(COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: req.secure || req.headers['x-forwarded-proto'] === 'https',
    maxAge: SESSION_DAYS * 86_400_000,
    path: '/',
  });
}

export function attachUser(req: Request, _res: Response, next: NextFunction) {
  req.userId = userIdFromCookie(req.headers.cookie) ?? undefined;
  next();
}

export function requireAuth(req: Request, _res: Response, next: NextFunction) {
  if (!req.userId) throw new HttpError(401, 'Please sign in to continue');
  next();
}

const attempts = new Map<string, { count: number; reset: number }>();

function rateLimit(req: Request, _res: Response, next: NextFunction) {
  const key = req.ip ?? 'unknown';
  const now = Date.now();
  const entry = attempts.get(key);
  if (!entry || entry.reset < now) attempts.set(key, { count: 1, reset: now + 15 * 60_000 });
  else if (++entry.count > 20) throw new HttpError(429, 'Too many attempts. Please wait a few minutes and try again.');
  next();
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const authRouter = Router();

authRouter.post('/register', rateLimit, (req, res) => {
  const name = String(req.body?.name ?? '').trim();
  const email = String(req.body?.email ?? '').trim().toLowerCase();
  const password = String(req.body?.password ?? '');
  if (!name || name.length > 60) throw badRequest('Please enter your name');
  if (!EMAIL_RE.test(email) || email.length > 200) throw badRequest('Please enter a valid email address');
  if (password.length < 8) throw badRequest('Password must be at least 8 characters');
  if (password.length > 200) throw badRequest('Password is too long');
  if (get('SELECT 1 FROM users WHERE email = ?', email)) throw new HttpError(409, 'An account with this email already exists');

  const user = tx(() => {
    const { lastInsertRowid } = run(
      'INSERT INTO users (email, name, password_hash, created_at) VALUES (?, ?, ?, ?)',
      email,
      name,
      hashPassword(password),
      Date.now(),
    );
    run('INSERT INTO accounts (user_id, cash) VALUES (?, ?)', lastInsertRowid, STARTING_CASH);
    return get<UserRow>('SELECT * FROM users WHERE id = ?', lastInsertRowid)!;
  });
  startSession(req, res, user.id);
  res.status(201).json({ user: publicUser(user) });
});

authRouter.post('/login', rateLimit, (req, res) => {
  const email = String(req.body?.email ?? '').trim().toLowerCase();
  const password = String(req.body?.password ?? '');
  const user = get<UserRow>('SELECT * FROM users WHERE email = ? AND is_guest = 0', email);
  if (!user || !verifyPassword(password, user.password_hash)) throw new HttpError(401, 'Incorrect email or password');
  startSession(req, res, user.id);
  res.json({ user: publicUser(user) });
});

const guestAttempts = new Map<string, { count: number; reset: number }>();

function guestRateLimit(req: Request, _res: Response, next: NextFunction) {
  const key = req.ip ?? 'unknown';
  const now = Date.now();
  const entry = guestAttempts.get(key);
  if (!entry || entry.reset < now) guestAttempts.set(key, { count: 1, reset: now + 60 * 60_000 });
  else if (++entry.count > 10) throw new HttpError(429, 'Too many guest sessions from this network. Please try again later.');
  next();
}

authRouter.post('/guest', guestRateLimit, (req, res) => {
  const existing = req.userId ? get<UserRow>('SELECT * FROM users WHERE id = ?', req.userId) : undefined;
  if (existing) return void res.json({ user: publicUser(existing) });

  const user = tx(() => {
    const { lastInsertRowid } = run(
      'INSERT INTO users (email, name, password_hash, created_at, is_guest) VALUES (?, ?, ?, ?, 1)',
      `${crypto.randomUUID()}@${GUEST_EMAIL_DOMAIN}`,
      'Guest trader',
      GUEST_PASSWORD_HASH,
      Date.now(),
    );
    run('INSERT INTO accounts (user_id, cash) VALUES (?, ?)', lastInsertRowid, STARTING_CASH);
    return get<UserRow>('SELECT * FROM users WHERE id = ?', lastInsertRowid)!;
  });
  startSession(req, res, user.id);
  res.status(201).json({ user: publicUser(user) });
});

authRouter.post('/upgrade', rateLimit, requireAuth, (req, res) => {
  const current = get<UserRow>('SELECT * FROM users WHERE id = ?', req.userId!);
  if (!current?.is_guest) throw badRequest('This account is already registered');
  const name = String(req.body?.name ?? '').trim();
  const email = String(req.body?.email ?? '').trim().toLowerCase();
  const password = String(req.body?.password ?? '');
  if (!name || name.length > 60) throw badRequest('Please enter your name');
  if (!EMAIL_RE.test(email) || email.length > 200) throw badRequest('Please enter a valid email address');
  if (password.length < 8) throw badRequest('Password must be at least 8 characters');
  if (password.length > 200) throw badRequest('Password is too long');
  if (get('SELECT 1 FROM users WHERE email = ?', email)) throw new HttpError(409, 'An account with this email already exists');

  run('UPDATE users SET email = ?, name = ?, password_hash = ?, is_guest = 0 WHERE id = ?', email, name, hashPassword(password), current.id);
  startSession(req, res, current.id);
  res.json({ user: publicUser(get<UserRow>('SELECT * FROM users WHERE id = ?', current.id)!) });
});

/** Guest sessions expire with their cookie, so their data is unreachable after that. */
export function purgeExpiredGuests() {
  const cutoff = Date.now() - SESSION_DAYS * 86_400_000;
  run('DELETE FROM users WHERE is_guest = 1 AND created_at < ?', cutoff);
}

authRouter.post('/logout', (_req, res) => {
  res.clearCookie(COOKIE, { path: '/' });
  res.status(204).end();
});

authRouter.get('/me', (req, res) => {
  const user = req.userId ? get<UserRow>('SELECT * FROM users WHERE id = ?', req.userId) : undefined;
  res.json({ user: user ? publicUser(user) : null });
});
