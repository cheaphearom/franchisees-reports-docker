import { sqlServerFromEnv } from './sqlServer.js';
import type { BillingSource } from './types.js';

/** The reports come straight from SQL Server once MSSQL_SERVER is set; until then the pages say they are not connected. */
export function billingFromEnv(env = process.env): BillingSource | undefined {
  return env.MSSQL_SERVER ? sqlServerFromEnv(env) : undefined;
}
