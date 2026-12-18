import { createApp } from './app.js';
import { billingFromEnv } from './billing/index.js';
import { configFromEnv } from './config.js';
import { postgresDb } from './db/client.js';

/** The API with its real dependencies (Postgres, SQL Server), read from environment variables on the first request. */
export const app = createApp(() => ({ config: configFromEnv(), db: postgresDb().db, billing: billingFromEnv() }));
