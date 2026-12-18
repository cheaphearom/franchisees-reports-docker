import bcrypt from 'bcryptjs';
import { and, eq } from 'drizzle-orm';
import type { Context, MiddlewareHandler } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { HTTPException } from 'hono/http-exception';
import { sign, verify } from 'hono/jwt';
import type { SessionUser } from '../../shared/types.js';
import type { AppEnv } from '../env.js';
import { users } from '../db/schema.js';

export const COOKIE = 'fr_session';
const SESSION_HOURS = 12;

export const hashPassword = (pw: string) => bcrypt.hash(pw, 10);
export const checkPassword = (pw: string, hash: string) => bcrypt.compare(pw, hash);

// Compared against when the email is unknown, so a wrong email takes as long as a wrong password.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 10);
export const dummyCheck = (pw: string) => bcrypt.compare(pw, DUMMY_HASH);

export async function startSession(c: Context<AppEnv>, userId: string) {
  const { config } = c.var;
  const exp = Math.floor(Date.now() / 1000) + SESSION_HOURS * 3600;
  const token = await sign({ sub: userId, exp }, config.sessionSecret, 'HS256');
  setCookie(c, COOKIE, token, {
    httpOnly: true,
    secure: config.secureCookies,
    sameSite: 'Strict',
    path: '/',
    maxAge: SESSION_HOURS * 3600,
  });
}

export function endSession(c: Context<AppEnv>) {
  deleteCookie(c, COOKIE, { path: '/', secure: c.var.config.secureCookies });
}

/**
 * Requires a valid session. The user is read from the database on every request, so a deactivated
 * user or a changed role takes effect at once, not when the cookie expires.
 */
export const requireUser: MiddlewareHandler<AppEnv> = async (c, next) => {
  const token = getCookie(c, COOKIE);
  if (!token) throw new HTTPException(401, { message: 'Please log in' });
  let sub: string;
  try {
    const payload = await verify(token, c.var.config.sessionSecret, 'HS256');
    sub = String(payload.sub);
  } catch {
    throw new HTTPException(401, { message: 'Your session has expired, please log in again' });
  }
  const [u] = await c.var.db.select().from(users).where(and(eq(users.id, sub), eq(users.isActive, true))).limit(1);
  if (!u) throw new HTTPException(401, { message: 'Please log in' });
  const user: SessionUser = { id: u.id, email: u.email, name: u.name, role: u.role };
  c.set('user', user);
  await next();
};

export const requireAdmin: MiddlewareHandler<AppEnv> = async (c, next) => {
  if (c.var.user?.role !== 'admin') throw new HTTPException(403, { message: 'Only admins can do this' });
  await next();
};
