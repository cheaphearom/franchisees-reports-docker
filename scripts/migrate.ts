// Applies the SQL migrations in drizzle/ to DATABASE_URL. Runs on every container start (safe to repeat).
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { postgresDb } from '../server/db/client.js';

const { db, pool } = postgresDb();
await migrate(db as never, { migrationsFolder: './drizzle' });
await pool.end();
console.log('Database is up to date');
