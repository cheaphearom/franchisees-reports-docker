import type { SessionUser } from '../shared/types.js';
import type { BillingSource } from './billing/types.js';
import type { AppConfig } from './config.js';
import type { DB } from './db/client.js';

export interface AppEnv {
  Variables: {
    config: AppConfig;
    db: DB;
    /** Billing reports source; undefined until SQL Server is set up */
    billing: BillingSource | undefined;
    user: SessionUser;
  };
}
