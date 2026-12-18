// Local API server for development (Vite proxies /api here). Also usable in Docker: node runs the same app.
import { serve } from '@hono/node-server';
import { app } from './production.js';

const port = Number(process.env.API_PORT ?? 8787);
serve({ fetch: app.fetch, port }, () => console.log(`API on http://localhost:${port}/api`));
