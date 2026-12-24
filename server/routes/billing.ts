import { Hono, type Context } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { z } from 'zod';
import type { AppEnv } from '../env.js';
import { requireUser } from '../auth/session.js';
import { addDays, DATE_RE, daysBetween, localDate } from '../reports/dates.js';
import { storesFor } from '../stores.js';
import { parse } from './validate.js';

/** The longest date range a report can ask for. */
export const BILLING_MAX_DAYS = 35;

const Query = z.object({
  from: z.string().regex(DATE_RE, 'use YYYY-MM-DD').optional(),
  to: z.string().regex(DATE_RE, 'use YYYY-MM-DD').optional(),
  search: z.string().trim().max(50).optional(),
  page: z.coerce.number().int().min(1).max(100_000).optional(),
  pageSize: z.coerce.number().int().min(1).max(5000).optional(),
  /** One store code; empty = all the stores the user may see. */
  store: z.string().trim().max(64).optional(),
});

/**
 * Checks the query and works out the stores: an admin sees every store (null = no filter) or the one picked;
 * a franchisee sees only their assigned stores, all of them or the one picked.
 * Returns stores = [] when the user may see no store: the report is then empty, without asking SQL Server.
 */
async function billingQuery(c: Context<AppEnv>) {
  const q = parse(Query, c.req.query());
  const today = localDate(Date.now(), c.var.config.reportTimezone);
  const asked = q.to ?? q.from ?? today;
  const from = q.from ?? asked;
  if (from > asked) throw new HTTPException(400, { message: '"from" must not be after "to"' });
  if (daysBetween(from, asked).length > BILLING_MAX_DAYS) throw new HTTPException(400, { message: `At most ${BILLING_MAX_DAYS} days at a time` });
  if (from > addDays(today, 1)) throw new HTTPException(400, { message: 'That date is in the future' });
  // This week or this month: the days still to come are left out.
  const to = asked > addDays(today, 1) ? addDays(today, 1) : asked;
  const user = c.var.user;
  let stores: string[] | null;
  if (user.role === 'admin') {
    stores = q.store ? [q.store] : null;
  } else {
    const mine = (await storesFor(c.var.db, user)).map((s) => s.code);
    if (q.store && !mine.includes(q.store)) throw new HTTPException(403, { message: 'You cannot see this store' });
    stores = q.store ? [q.store] : mine;
  }
  return { from, to, stores, search: q.search ?? '', page: q.page ?? 1, pageSize: q.pageSize ?? 100 };
}

function source(c: Context<AppEnv>) {
  const b = c.var.billing;
  if (!b) throw new HTTPException(503, { message: 'Billing reports are not connected yet. Head office: set the MSSQL_* settings in .env and restart the container.' });
  return b;
}

/** Billing reports (Sheets 1–4), for every logged-in user. */
export const billingRoutes = new Hono<AppEnv>()
  .use(requireUser)
  .get('/stores', async (c) => c.json({ data: await storesFor(c.var.db, c.var.user) }))
  .get('/tender-totals', async (c) => {
    const b = source(c);
    const q = await billingQuery(c);
    return c.json({ from: q.from, to: q.to, data: q.stores?.length === 0 ? [] : await b.tenderTotals(q) });
  })
  .get('/transactions', async (c) => {
    const b = source(c);
    const q = await billingQuery(c);
    return c.json(q.stores?.length === 0 ? emptyPage(q) : await b.transactions(q));
  })
  .get('/items', async (c) => {
    const b = source(c);
    const q = await billingQuery(c);
    return c.json(q.stores?.length === 0 ? emptyPage(q) : await b.items(q));
  });

function emptyPage(q: { from: string; to: string; page: number; pageSize: number }) {
  return { from: q.from, to: q.to, page: q.page, pageSize: q.pageSize, count: 0, hasMore: false, data: [] };
}
