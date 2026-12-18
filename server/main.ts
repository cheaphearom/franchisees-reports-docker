// The Docker container's server: the API under /api and the built website (dist/) from one Node process.
import { existsSync, readFileSync } from 'node:fs';
import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { Hono } from 'hono';
import { app as api } from './production.js';

const root = process.env.WEB_ROOT ?? './dist';
if (!existsSync(`${root}/index.html`)) throw new Error(`No website build in ${root}: run npm run build first`);
const indexHtml = readFileSync(`${root}/index.html`, 'utf8');

const server = new Hono();
server.all('/api/*', (c) => api.fetch(c.req.raw));
// Built files: hashed names under /assets never change, so they can be cached for a year.
server.use('/assets/*', async (c, next) => {
  await next();
  if (c.res.ok) c.header('Cache-Control', 'public, max-age=31536000, immutable');
});
server.use('*', serveStatic({ root }));
// Any other path is a page of the website (e.g. /billing/items): the app shows it.
server.get('*', (c) => {
  c.header('Cache-Control', 'no-cache');
  return c.html(indexHtml);
});

const port = Number(process.env.PORT ?? 8080);
const s = serve({ fetch: server.fetch, port, hostname: '0.0.0.0' }, () => console.log(`Franchisee reports on http://0.0.0.0:${port}`));
for (const sig of ['SIGINT', 'SIGTERM'] as const) process.on(sig, () => s.close(() => process.exit(0)));
