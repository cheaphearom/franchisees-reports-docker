import { eq } from 'drizzle-orm';
import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { z } from 'zod';
import { users } from '../db/schema.js';
import type { AppEnv } from '../env.js';
import { checkPassword, dummyCheck, endSession, requireUser, startSession } from '../auth/session.js';
import { parseJson } from './validate.js';

const LoginBody = z.object({ email: z.string().trim().toLowerCase().email().max(254), password: z.string().min(1).max(200) });

// Kept in memory: restarting the container resets the counts.
const attempts = new Map<string, { n: number; until: number }>();
const MAX_ATTEMPTS = 10;
const WINDOW_MS = 10 * 60_000;

function clientKey(c: { req: { header(n: string): string | undefined } }) {
  return (c.req.header('x-forwarded-for') ?? '').split(',')[0].trim() || 'local';
}

export const authRoutes = new Hono<AppEnv>()
  .post('/login', async (c) => {
    const key = clientKey(c);
    const now = Date.now();
    const a = attempts.get(key);
    if (a && a.until > now && a.n >= MAX_ATTEMPTS) {
      throw new HTTPException(429, { message: 'Too many login attempts. Try again in a few minutes.' });
    }
    const body = await parseJson(c, LoginBody);
    const [u] = await c.var.db.select().from(users).where(eq(users.email, body.email)).limit(1);
    const ok = u ? await checkPassword(body.password, u.passwordHash) : await dummyCheck(body.password);
    if (!u || !ok || !u.isActive) {
      attempts.set(key, a && a.until > now ? { n: a.n + 1, until: a.until } : { n: 1, until: now + WINDOW_MS });
      throw new HTTPException(401, { message: 'Wrong email or password' });
    }
    attempts.delete(key);
    await startSession(c, u.id);
    return c.json({ user: { id: u.id, email: u.email, name: u.name, role: u.role } });
  })
  .post('/logout', (c) => {
    endSession(c);
    return c.json({ ok: true });
  })
  .get('/me', requireUser, (c) => c.json({ user: c.var.user }));
