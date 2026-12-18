import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { secureHeaders } from 'hono/secure-headers';
import { BillingSourceError } from './billing/rows.js';
import type { BillingSource } from './billing/types.js';
import type { AppConfig } from './config.js';
import type { DB } from './db/client.js';
import type { AppEnv } from './env.js';
import { adminRoutes } from './routes/admin.js';
import { authRoutes } from './routes/auth.js';
import { billingRoutes } from './routes/billing.js';

export interface AppDeps {
  config: AppConfig;
  db: DB;
  /** Reports (the office SQL Server); leave out until it is set up */
  billing?: BillingSource;
}

/** The whole API. Hosting (the Docker server, the dev server, tests) only decides how deps are made. */
export function createApp(deps: AppDeps | (() => AppDeps)) {
  let resolved: AppDeps | undefined;
  const get = () => (resolved ??= typeof deps === 'function' ? deps() : deps);

  const app = new Hono<AppEnv>().basePath('/api');
  app.use(secureHeaders());
  app.use(async (c, next) => {
    const d = get();
    c.set('config', d.config);
    c.set('db', d.db);
    c.set('billing', d.billing);
    c.header('Cache-Control', 'no-store');
    await next();
  });

  app.get('/health', (c) => c.json({ ok: true, billing: c.var.billing?.name ?? 'not connected' }));
  app.route('/auth', authRoutes);
  app.route('/admin', adminRoutes);
  app.route('/billing', billingRoutes);

  app.notFound((c) => c.json({ message: 'Not found' }, 404));
  app.onError((err, c) => {
    if (err instanceof HTTPException) return c.json({ message: err.message }, err.status);
    if (err instanceof BillingSourceError) {
      console.error(err.message);
      return c.json({ message: err.status === 0 ? 'The office database cannot be reached right now. Please try again later.' : 'The office database did not answer correctly. Please try again later.' }, 502);
    }
    console.error(err);
    return c.json({ message: 'Something went wrong' }, 500);
  });
  return app;
}

export type App = ReturnType<typeof createApp>;
