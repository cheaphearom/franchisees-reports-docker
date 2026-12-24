import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../server/app.js';
import { hashPassword } from '../server/auth/session.js';
import type { DB } from '../server/db/client.js';
import * as schema from '../server/db/schema.js';
import type { BillingQuery, BillingSource } from '../server/billing/types.js';

const billingSeen: BillingQuery[] = [];
const billing: BillingSource = {
  name: 'fake',
  tenderTotals: async (q) => {
    billingSeen.push(q);
    return [{ tenderType: 'Grab', salesType: 'DELIVERY', txnType: 'SALE', payments: 2, amount: 22, discount: 0 }];
  },
  transactions: async (q) => ({ from: q.from, to: q.to, page: q.page, pageSize: q.pageSize, count: 0, hasMore: false, data: [] }),
  items: async (q) => {
    billingSeen.push(q);
    return { from: q.from, to: q.to, page: q.page, pageSize: q.pageSize, count: 0, hasMore: false, data: [] };
  },
};

let app: ReturnType<typeof createApp>;
let appWithoutBilling: ReturnType<typeof createApp>;

beforeAll(async () => {
  const pg = new PGlite();
  const db = drizzle(pg, { schema });
  await migrate(db, { migrationsFolder: './drizzle' });
  await db.insert(schema.users).values({ email: 'admin@test.local', name: 'Admin', role: 'admin', passwordHash: await hashPassword('admin-pass-1') });
  app = createApp({
    config: { sessionSecret: 'x'.repeat(40), reportTimezone: 'Asia/Phnom_Penh', secureCookies: false },
    db: db as unknown as DB,
    billing,
  });
  appWithoutBilling = createApp({
    config: { sessionSecret: 'x'.repeat(40), reportTimezone: 'Asia/Phnom_Penh', secureCookies: false },
    db: db as unknown as DB,
  });
});

async function call(path: string, init: RequestInit & { cookie?: string } = {}) {
  const headers = new Headers(init.headers);
  if (init.cookie) headers.set('cookie', init.cookie);
  if (init.body) headers.set('content-type', 'application/json');
  const res = await app.request(`/api${path}`, { ...init, headers });
  return { status: res.status, body: (await res.json()) as any, setCookie: res.headers.get('set-cookie') };
}

async function login(email: string, password: string) {
  const r = await call('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) });
  expect(r.status).toBe(200);
  expect(r.setCookie).toMatch(/HttpOnly/);
  return r.setCookie!.split(';')[0];
}

describe('API', () => {
  it('refuses requests without a login, and wrong passwords', async () => {
    expect((await call('/billing/tender-totals')).status).toBe(401);
    expect((await call('/auth/login', { method: 'POST', body: JSON.stringify({ email: 'admin@test.local', password: 'nope' }) })).status).toBe(401);
    expect((await call('/auth/me', { cookie: 'fr_session=forged' })).status).toBe(401);
  });

  it('lets an admin create a franchisee, who sees the reports but not the users', async () => {
    const admin = await login('admin@test.local', 'admin-pass-1');
    expect((await call('/auth/me', { cookie: admin })).body.user.role).toBe('admin');

    const created = await call('/admin/users', { method: 'POST', cookie: admin, body: JSON.stringify({ email: 'F@Test.local', name: 'Franchisee', password: 'franchise-1', role: 'franchisee' }) });
    expect(created.status).toBe(201);
    expect(created.body.data).toMatchObject({ email: 'f@test.local', role: 'franchisee', isActive: true });
    expect(created.body.data.passwordHash).toBeUndefined();
    expect(created.body.data.storeCodes).toEqual([]);
    expect((await call('/admin/users', { method: 'POST', cookie: admin, body: JSON.stringify({ email: 'f@test.local', name: 'Again', password: 'franchise-1', role: 'franchisee' }) })).status).toBe(409);

    const f = await login('f@test.local', 'franchise-1');
    expect((await call('/admin/users', { cookie: f })).status).toBe(403);
    // No store yet: an empty report, without asking SQL Server.
    const seen = billingSeen.length;
    const none = await call('/billing/tender-totals?from=2026-12-01', { cookie: f });
    expect(none.status).toBe(200);
    expect(none.body.data).toEqual([]);
    expect(billingSeen.length).toBe(seen);

    // Turning the user off ends their access at once.
    await call(`/admin/users/${created.body.data.id}`, { method: 'PATCH', cookie: admin, body: JSON.stringify({ isActive: false }) });
    expect((await call('/billing/tender-totals', { cookie: f })).status).toBe(401);
  });

  it('does not let an admin lock themselves out', async () => {
    const admin = await login('admin@test.local', 'admin-pass-1');
    const me = (await call('/auth/me', { cookie: admin })).body.user;
    expect((await call(`/admin/users/${me.id}`, { method: 'PATCH', cookie: admin, body: JSON.stringify({ isActive: false }) })).status).toBe(400);
  });

  it('keeps stores in the database and limits each franchisee to their own stores', async () => {
    const admin = await login('admin@test.local', 'admin-pass-1');
    for (const s of [{ code: 'F001', name: 'Riverside' }, { code: 'F002', name: 'Toul Kork' }, { code: 'F003', name: 'Siem Reap' }]) {
      expect((await call('/admin/stores', { method: 'POST', cookie: admin, body: JSON.stringify(s) })).status).toBe(201);
    }
    expect((await call('/admin/stores', { method: 'POST', cookie: admin, body: JSON.stringify({ code: 'F001', name: 'Again' }) })).status).toBe(409);
    expect((await call('/admin/stores', { method: 'POST', cookie: admin, body: JSON.stringify({ code: 'F 9', name: 'Bad' }) })).status).toBe(400);

    // Unknown store codes are refused, known ones are saved.
    expect((await call('/admin/users', { method: 'POST', cookie: admin, body: JSON.stringify({ email: 'x@test.local', name: 'X', password: 'franchise-1', role: 'franchisee', storeCodes: ['F999'] }) })).status).toBe(400);
    const made = await call('/admin/users', { method: 'POST', cookie: admin, body: JSON.stringify({ email: 'g@test.local', name: 'G', password: 'franchise-1', role: 'franchisee', storeCodes: ['F002', 'F001'] }) });
    expect(made.status).toBe(201);
    expect(made.body.data.storeCodes).toEqual(['F001', 'F002']);

    const g = await login('g@test.local', 'franchise-1');
    expect((await call('/billing/stores', { cookie: g })).body.data.map((s: { code: string }) => s.code)).toEqual(['F001', 'F002']);
    expect((await call('/billing/stores', { cookie: admin })).body.data).toHaveLength(3);

    await call('/billing/tender-totals?from=2026-12-01', { cookie: g });
    expect(billingSeen.at(-1)).toMatchObject({ stores: ['F001', 'F002'] });
    await call('/billing/items?from=2026-12-01&store=F002', { cookie: g });
    expect(billingSeen.at(-1)).toMatchObject({ stores: ['F002'] });
    expect((await call('/billing/items?from=2026-12-01&store=F003', { cookie: g })).status).toBe(403);
    await call('/billing/items?from=2026-12-01&store=F003', { cookie: admin });
    expect(billingSeen.at(-1)).toMatchObject({ stores: ['F003'] });

    // A turned-off store disappears from the franchisee's stores; changing the list replaces it.
    expect((await call('/admin/stores/F002', { method: 'PATCH', cookie: admin, body: JSON.stringify({ isActive: false }) })).body.data.isActive).toBe(false);
    expect((await call('/billing/stores', { cookie: g })).body.data.map((s: { code: string }) => s.code)).toEqual(['F001']);
    const changed = await call(`/admin/users/${made.body.data.id}`, { method: 'PATCH', cookie: admin, body: JSON.stringify({ storeCodes: ['F003'] }) });
    expect(changed.body.data.storeCodes).toEqual(['F003']);
    expect((await call('/admin/stores', { cookie: g })).status).toBe(403);
  });

  it('serves the reports for every store added together, and checks the dates', async () => {
    expect((await call('/billing/tender-totals')).status).toBe(401);
    const admin = await login('admin@test.local', 'admin-pass-1');
    const r = await call('/billing/tender-totals?from=2026-11-25&to=2026-12-05', { cookie: admin });
    expect(r.status).toBe(200);
    expect(r.body.data[0]).toMatchObject({ tenderType: 'Grab', amount: 22 });
    expect(billingSeen.at(-1)).toMatchObject({ from: '2026-11-25', to: '2026-12-05', stores: null });
    await call('/billing/items?from=2026-12-01&to=2026-12-01&search=F001&page=3', { cookie: admin });
    expect(billingSeen.at(-1)).toMatchObject({ stores: null, search: 'F001', page: 3, pageSize: 100 });
    expect((await call('/billing/items?from=2026-10-01&to=2026-11-30', { cookie: admin })).status).toBe(400);
    expect((await call('/billing/items?from=2026-12-06&to=2026-12-05', { cookie: admin })).status).toBe(400);
    expect((await call('/billing/items?from=5-12-2026', { cookie: admin })).status).toBe(400);
    const off = await appWithoutBilling.request('/api/billing/tender-totals', { headers: { cookie: admin } });
    expect(off.status).toBe(503);
  });
});
