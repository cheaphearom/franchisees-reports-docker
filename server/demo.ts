// Runs the API with an in-memory database and made-up sales, so the app can be tried without Postgres or SQL Server.
// npm run demo  ->  logins: admin@demo.local / demo-admin-1, franchisee@demo.local / demo-franchisee-1
import { PGlite } from '@electric-sql/pglite';
import { serve } from '@hono/node-server';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { createApp } from './app.js';
import { hashPassword } from './auth/session.js';
import { demoBilling } from './billing/demo.js';
import type { DB } from './db/client.js';
import * as schema from './db/schema.js';

// DEMO_DELAY_MS=2000 npm run demo  -> answers slowly, like a busy database, to see the loading screens.
const delay = () => new Promise((r) => setTimeout(r, Number(process.env.DEMO_DELAY_MS ?? 0)));

const db = drizzle(new PGlite(), { schema });
await migrate(db, { migrationsFolder: './drizzle' });
await db.insert(schema.stores).values([
  { code: 'F001', name: 'Riverside', location: 'Daun Penh, Phnom Penh' },
  { code: 'F002', name: 'Toul Kork', location: 'Toul Kork, Phnom Penh' },
  { code: 'F003', name: 'Siem Reap', location: 'Siem Reap' },
]);
const [, franchisee] = await db.insert(schema.users).values([
  { email: 'admin@demo.local', name: 'Head Office', role: 'admin', passwordHash: await hashPassword('demo-admin-1') },
  { email: 'franchisee@demo.local', name: 'Demo Franchisee', role: 'franchisee', passwordHash: await hashPassword('demo-franchisee-1') },
]).returning({ id: schema.users.id });
// The demo franchisee sees two of the three stores.
await db.insert(schema.userStores).values([{ userId: franchisee.id, storeId: 'F001' }, { userId: franchisee.id, storeId: 'F002' }]);

const app = createApp({
  config: { sessionSecret: 'demo-secret-demo-secret-demo-secret!!', reportTimezone: 'Asia/Phnom_Penh', secureCookies: false },
  db: db as unknown as DB,
  // Made-up sales for the three stores.
  billing: demoBilling(['F001', 'F002', 'F003'], delay),
});
const port = Number(process.env.API_PORT ?? 8787);
serve({ fetch: app.fetch, port }, () => console.log(`Demo API on http://localhost:${port}/api (in-memory data)`));
