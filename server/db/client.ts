import pg from 'pg';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import { drizzle } from 'drizzle-orm/node-postgres';
import { requiredEnv } from '../config.js';
import * as schema from './schema.js';

/** Any Postgres driver works (node-postgres in Docker, PGlite in tests and the demo). */
export type DB = PgDatabase<PgQueryResultHKT, typeof schema>;

/** The Postgres container (DATABASE_URL), through one connection pool for the whole app. */
export function postgresDb(url = requiredEnv('DATABASE_URL')): { db: DB; pool: pg.Pool } {
  const pool = new pg.Pool({ connectionString: url, max: 10 });
  pool.on('error', (e) => console.error('Postgres:', e.message));
  return { db: drizzle(pool, { schema }) as unknown as DB, pool };
}
