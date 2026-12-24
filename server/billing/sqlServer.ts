// Reads the reports straight from SQL Server (the container runs in the office, so it can reach it).
// Tender totals are added up here from the raw rows, as the office PHP file did; transactions and items come a page at a time.
import sql from 'mssql';
import type { ItemRow, Page, TenderTotal, TransactionRow } from '../../shared/billing.js';
import { BillingSourceError, toItem, toTenderTotal, toTransaction } from './rows.js';
import {
  DEFAULT_COLUMNS, itemsSql, mergeColumns, paymentRowsSql, quoteName, registerRowsSql, tenderNamesSql, transactionsSql,
  type Columns, type SqlStatement,
} from './sql.js';
import type { BillingPageQuery, BillingQuery, BillingSource } from './types.js';

type Row = Record<string, unknown>;
/** Runs one statement. With onRow, rows are handed over one at a time (a month of payments never sits in memory). */
export type RunQuery = (s: SqlStatement, onRow?: (row: Row) => void) => Promise<Row[]>;

export interface SqlServerSettings {
  server: string;
  port: number;
  instanceName?: string;
  database: string;
  user: string;
  password: string;
  encrypt: boolean;
  trustServerCertificate: boolean;
}

/** One connection pool for the server, reused by every request. A failed connect is forgotten, so the next request tries again. */
function poolRunner(cfg: SqlServerSettings): RunQuery {
  let pool: Promise<sql.ConnectionPool> | undefined;
  const getPool = () =>
    (pool ??= new sql.ConnectionPool({
      server: cfg.server,
      port: cfg.instanceName ? undefined : cfg.port,
      database: cfg.database,
      user: cfg.user,
      password: cfg.password,
      options: { encrypt: cfg.encrypt, trustServerCertificate: cfg.trustServerCertificate, instanceName: cfg.instanceName, useUTC: false },
      pool: { max: 10, min: 0, idleTimeoutMillis: 30_000 },
      connectionTimeout: 15_000,
      requestTimeout: 120_000,
    })
      .connect()
      .catch((e: unknown) => {
        pool = undefined;
        throw e;
      }));

  return async ({ text, params }, onRow) => {
    let p: sql.ConnectionPool;
    try {
      p = await getPool();
    } catch (e) {
      throw new BillingSourceError(0, `Cannot connect to SQL Server: ${(e as Error).message}`);
    }
    const req = p.request();
    for (const [name, value] of Object.entries(params)) {
      if (typeof value === 'number') req.input(name, sql.Int, value);
      else req.input(name, sql.NVarChar(200), value);
    }
    // The real reason (e.g. a column name) goes to the log; the page gets a plain message.
    const failed = (e: unknown) => (e instanceof BillingSourceError ? e : new BillingSourceError(500, `SQL Server query failed: ${(e as Error).message}`));
    if (!onRow) {
      try {
        return (await req.query(text)).recordset as Row[];
      } catch (e) {
        throw failed(e);
      }
    }
    return new Promise<Row[]>((resolve, reject) => {
      let error: unknown;
      req.stream = true;
      req.on('row', (row: Row) => {
        if (error) return;
        try {
          onRow(row);
        } catch (e) {
          error = e;
        }
      });
      req.on('error', (e: unknown) => (error ??= e));
      req.on('done', () => (error ? reject(failed(error)) : resolve([])));
      req.query(text).catch((e: unknown) => (error ??= e));
    });
  };
}

const s = (v: unknown) => (v === null || v === undefined ? '' : String(v).trim());

/** The payment's tender name: its own name if set, else the name for its code ("01" and "1" both match), else the code itself. */
export function tenderName(name: unknown, code: unknown, names: Map<string, string>): string {
  const own = s(name);
  if (own) return own;
  const c = s(code);
  const short = c.replace(/^0+/, '');
  return names.get(c) ?? (short ? names.get(short) : undefined) ?? c;
}

export class SqlServerBilling implements BillingSource {
  readonly name = 'sqlserver';
  private readonly run: RunQuery;
  constructor(private readonly o: { run: RunQuery | SqlServerSettings; schema?: string; columns?: Columns }) {
    this.run = typeof o.run === 'function' ? o.run : poolRunner(o.run);
  }
  private get schema() { return this.o.schema ?? 'dbo'; }
  private get columns() { return this.o.columns ?? DEFAULT_COLUMNS; }

  /** Tender type code -> name. The table is small, so it is read on each request (names changed in the POS show at once). */
  private async tenderNames(): Promise<Map<string, string>> {
    const names = new Map<string, string>();
    const stmt = tenderNamesSql(this.schema, this.columns);
    if (!stmt) return names;
    for (const n of await this.run(stmt)) {
      const code = s(n.code);
      const name = s(n.name);
      if (!code || !name || names.has(code)) continue;
      names.set(code, name);
      const short = code.replace(/^0+/, '');
      if (short && !names.has(short)) names.set(short, name);
    }
    return names;
  }

  async tenderTotals(q: BillingQuery): Promise<TenderTotal[]> {
    const x = { from: q.from, to: q.to, stores: q.stores ?? [] };
    const names = await this.tenderNames();

    // 1. Each receipt's sales type, type, discount and amount paid. A receipt listed more than once keeps its latest
    //    row, so a payment is never counted twice.
    const receipts = new Map<string, { salesType: unknown; txnType: unknown; d: string; discount: number; paid: number; given: boolean }>();
    await this.run(registerRowsSql(this.schema, this.columns, x), (r) => {
      const key = `${s(r.store)}|${s(r.receipt)}`;
      const d = s(r.d);
      const had = receipts.get(key);
      if (!had || d > had.d) {
        receipts.set(key, { salesType: r.salesType, txnType: r.txnType, d, discount: Math.abs(Number(r.discount) || 0), paid: Math.abs(Number(r.paid) || 0), given: false });
      }
    });

    // 2. Payments, added up by tender type and the receipt's sales type and type as they are read.
    //    Discount: the receipt's discount x this payment / what was paid on the receipt. If the amount paid is not
    //    known (0), the whole discount goes to the receipt's first payment.
    const totals = new Map<string, { tenderType: string; salesType: unknown; txnType: unknown; payments: number; amount: number; discount: number }>();
    await this.run(paymentRowsSql(this.schema, this.columns, x), (p) => {
      const tenderType = tenderName(p.tenderType, p.tenderCode, names);
      const reg = receipts.get(`${s(p.store)}|${s(p.receipt)}`);
      const salesType = reg?.salesType ?? null;
      const txnType = reg?.txnType ?? null;
      const group = JSON.stringify([tenderType, salesType, txnType]);
      let t = totals.get(group);
      if (!t) totals.set(group, (t = { tenderType, salesType, txnType, payments: 0, amount: 0, discount: 0 }));
      const amount = Number(p.amount ?? 0) || 0;
      t.payments += 1;
      t.amount += amount;
      if (reg && reg.discount > 0) {
        if (reg.paid >= 0.005) t.discount += (reg.discount * amount) / reg.paid;
        else if (!reg.given) {
          t.discount += reg.discount;
          reg.given = true;
        }
      }
    });

    const rows = [...totals.values()].map((t) => toTenderTotal({ ...t, amount: Math.round(t.amount * 10_000) / 10_000, discount: Math.round(t.discount * 10_000) / 10_000 }));
    const cmp = (a: string | null, b: string | null) => (a ?? '').localeCompare(b ?? '');
    return rows.sort((a, b) => cmp(a.tenderType, b.tenderType) || cmp(a.salesType, b.salesType) || cmp(a.txnType, b.txnType));
  }

  private async page<T>(q: BillingPageQuery, build: typeof transactionsSql, map: (x: Row) => T): Promise<Page<T>> {
    // One extra row tells whether there is a next page.
    const rows = await this.run(build(this.schema, this.columns, { from: q.from, to: q.to, stores: q.stores ?? [], search: q.search, offset: (q.page - 1) * q.pageSize, take: q.pageSize + 1 }));
    const data = rows.slice(0, q.pageSize).map(map);
    return { from: q.from, to: q.to, page: q.page, pageSize: q.pageSize, count: data.length, hasMore: rows.length > q.pageSize, data };
  }

  async transactions(q: BillingPageQuery): Promise<Page<TransactionRow>> {
    const names = await this.tenderNames();
    return this.page(q, transactionsSql, (r) => toTransaction({ ...r, tenderType: tenderName(r.tenderType, r.tenderCode, names) }));
  }

  items(q: BillingPageQuery): Promise<Page<ItemRow>> {
    return this.page(q, itemsSql, toItem);
  }
}

const flag = (v: string | undefined, fallback: boolean) => (v ? /^(1|true|yes)$/i.test(v) : fallback);

/** SQL Server from MSSQL_* settings. Column names that differ go in MSSQL_COLUMNS as JSON. */
export function sqlServerFromEnv(env = process.env): SqlServerBilling {
  const need = (k: string) => {
    const v = env[k];
    if (!v) throw new Error(`Missing environment variable ${k} (reports from SQL Server)`);
    return v;
  };
  const schema = env.MSSQL_SCHEMA || 'dbo';
  quoteName(schema);
  return new SqlServerBilling({
    schema,
    columns: env.MSSQL_COLUMNS ? mergeColumns(JSON.parse(env.MSSQL_COLUMNS)) : DEFAULT_COLUMNS,
    run: {
      server: need('MSSQL_SERVER'),
      port: Number(env.MSSQL_PORT || 1433),
      instanceName: env.MSSQL_INSTANCE || undefined,
      database: need('MSSQL_DATABASE'),
      user: need('MSSQL_USER'),
      password: need('MSSQL_PASSWORD'),
      // Office SQL Servers rarely have a proper certificate: still encrypted, but the server isn't verified.
      encrypt: flag(env.MSSQL_ENCRYPT, true),
      trustServerCertificate: flag(env.MSSQL_TRUST_SERVER_CERTIFICATE, true),
    },
  });
}
