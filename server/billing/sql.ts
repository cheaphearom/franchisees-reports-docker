// The SQL for the reports, run by sqlServer.ts. Every value is a parameter; table and column names come from
// the settings (DEFAULT_COLUMNS, or MSSQL_COLUMNS), never from a request.
//
// Tender totals: SQL Server only reads the raw rows (just the columns needed) and sqlServer.ts adds them up,
// the same way the office PHP file did. Transactions and items are read one page at a time.

export interface SqlStatement {
  text: string;
  /** Parameter values, used as @name in the text. Dates are 'YYYYMMDD' strings (read the same whatever SQL Server's language). */
  params: Record<string, string | number>;
}

// Letters, digits, spaces and the punctuation real column names use ("Receipt No.", "Discount %").
// No "]" (it would end the quoted name), no quotes, semicolons or control characters.
const IDENT = /^[A-Za-z_][A-Za-z0-9_ .%#\/()-]{0,127}$/;

/** Quotes a table or column name for SQL Server. Names come from code or settings, never from a request. */
export function quoteName(name: string): string {
  if (!IDENT.test(name) || name.includes('--')) throw new Error(`Not a valid SQL Server name: "${name}"`);
  return `[${name}]`;
}

const q = quoteName;

/** A column setting: a name, null (the table has no such column: the website shows "–"), or names added together. */
export type ColumnName = string | null | string[];

/** YYYY-MM-DD moved by some days, as YYYY-MM-DD. */
export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
export const nextDay = (date: string) => addDays(date, 1);
/** YYYY-MM-DD -> YYYYMMDD for SQL Server. */
export const sqlDate = (date: string) => date.replaceAll('-', '');

// Column names of the tables, as they are in SQL Server. If yours differ, put only the ones that differ in
// MSSQL_COLUMNS as JSON, for example: {"payments":{"receipt":"Receipt No_"},"items":{"category":null}}
export const DEFAULT_COLUMNS = {
  /** PaymentEntries: one row per payment (tender) on a receipt */
  payments: {
    table: 'PaymentEntries',
    transactionNo: 'Transaction_No',
    store: 'Store_No',
    receipt: 'Receipt_No',
    /** Often empty (NULL); then the code below is looked up in tenderNames */
    tender: 'Tender_Type_Name',
    tenderCode: 'Tender_Type',
    amount: 'Amount_Tendered',
    currency: 'Currency_Code',
    amountInCurrency: 'Amount_in_Currency',
    date: 'Date',
    time: 'Time',
  } as Record<string, ColumnName>,
  /** Tender type code -> name, e.g. 11 -> "ABA QR USD". Set table to null if there is no such table. */
  tenderNames: {
    table: 'tenderTypeNames',
    code: 'Code',
    name: 'Description',
  } as Record<string, ColumnName>,
  /** TransactionRegisters: one row per receipt, with its sales type */
  register: {
    table: 'TransactionRegisters',
    store: 'Store_No',
    receipt: 'Receipt_No',
    salesType: 'Sales_Type',
    serviceFlow: 'NWV_BR_BWN_Service_Flow',
    type: 'Transaction_Type',
    date: 'Date',
    /** The receipt's discount, shared out over its payments by amount paid; null = leave discount out */
    discount: 'Discount_Amount',
    /** What was paid on the receipt */
    payment: 'Payment',
  } as Record<string, ColumnName>,
  /** SalesEntries: one row per item on a receipt */
  items: {
    table: 'SalesEntries',
    store: 'Store_No',
    terminal: 'POS_Terminal_No',
    receipt: 'Receipt_No',
    itemNo: 'Item_No',
    category: null, // SalesEntries has no item category column
    product: 'Item_Description',
    unitPrice: 'Price',
    netPrice: 'Net_Amount', // the line's net amount, without VAT
    quantity: 'Quantity',
    discountPct: null, // SalesEntries has no discount % column
    discountAmount: 'Discount_Amount',
    date: 'Date',
    time: 'Time',
    total: ['Net_Amount', 'VAT_Amount'], // net + VAT
  } as Record<string, ColumnName>,
};

export type Columns = typeof DEFAULT_COLUMNS;

// Columns that must be a single name (they are used in WHERE, JOIN or ORDER BY). The others may be null or a list.
const REQUIRED: Record<keyof Columns, string[]> = {
  payments: ['table', 'transactionNo', 'store', 'receipt', 'tender', 'tenderCode', 'amount', 'date', 'time'],
  tenderNames: ['code', 'name'],
  register: ['table', 'store', 'receipt', 'salesType', 'type', 'date'],
  items: ['table', 'store', 'terminal', 'receipt', 'itemNo', 'date', 'time'],
};

/** Defaults, with the names from MSSQL_COLUMNS on top. Every name is checked here, at start-up. */
export function mergeColumns(overrides: Partial<Record<keyof Columns, Record<string, unknown>>>): Columns {
  const out = structuredClone(DEFAULT_COLUMNS);
  for (const table of Object.keys(out) as (keyof Columns)[]) {
    for (const [key, name] of Object.entries(overrides[table] ?? {})) {
      if (!(key in out[table])) throw new Error(`MSSQL_COLUMNS: "${table}.${key}" is not a known column. Known: ${Object.keys(out[table]).join(', ')}`);
      const ok = name === null || typeof name === 'string' || (Array.isArray(name) && name.length > 0 && name.every((n) => typeof n === 'string'));
      if (!ok) throw new Error(`MSSQL_COLUMNS: "${table}.${key}" must be a column name, null or a list of names`);
      out[table][key] = name as ColumnName;
    }
    for (const [key, name] of Object.entries(out[table])) {
      const single = REQUIRED[table].includes(key) && !(table === 'tenderNames' && out.tenderNames.table === null);
      if (single && typeof name !== 'string') throw new Error(`MSSQL_COLUMNS: "${table}.${key}" must be one column name`);
      for (const n of name === null ? [] : Array.isArray(name) ? name : [name]) quoteName(n);
    }
  }
  return out;
}

export interface BillingQuery {
  from: string; // YYYY-MM-DD, inclusive
  to: string; // YYYY-MM-DD, inclusive
  stores: string[]; // store numbers, empty = all
}

export interface PagedQuery extends BillingQuery {
  /** Part of a receipt / transaction / item number */
  search: string;
  offset: number;
  take: number;
}

const one = (n: ColumnName) => n as string; // checked in mergeColumns
const table = (schema: string, name: ColumnName) => `${q(schema)}.${q(one(name))}`;
const ref = (alias: string, name: ColumnName) => `${alias}.${q(one(name))}`;

/** A column in the SELECT list: alias.[name], NULL when the table has none, or columns added together. */
export function col(alias: string, name: ColumnName): string {
  if (name === null) return 'NULL';
  if (Array.isArray(name)) return `(${name.map((n) => `ISNULL(${alias}.${q(n)}, 0)`).join(' + ')})`;
  return `${alias}.${q(name)}`;
}

/** "AND alias.[store] IN (@s0, @s1, …)" for the stores, adding them to params; "" when every store is wanted. */
function storeFilter(alias: string, column: ColumnName, stores: string[], params: SqlStatement['params'], prefix: string): string {
  if (!stores.length) return '';
  const names = stores.map((code, i) => {
    params[`${prefix}${i}`] = code;
    return `@${prefix}${i}`;
  });
  return ` AND ${ref(alias, column)} IN (${names.join(', ')})`;
}

/** "abc" -> "%abc%", with LIKE's own wildcards taken literally. */
export const likeParam = (s: string) => `%${s.replace(/[[%_]/g, (ch) => `[${ch}]`)}%`;

/** Tender type code -> name, the whole (small) table. */
export function tenderNamesSql(schema: string, c: Columns): SqlStatement | null {
  const N = c.tenderNames;
  if (N.table === null) return null;
  return { text: `SELECT n.${q(one(N.code))} AS code, n.${q(one(N.name))} AS name FROM ${table(schema, N.table)} n;`, params: {} };
}

// Register rows are read for one extra day on each side, for receipts that run past midnight.
const registerRange = (x: BillingQuery, params: SqlStatement['params']) => {
  params.regFrom = sqlDate(addDays(x.from, -1));
  params.regToNext = sqlDate(addDays(x.to, 2));
};

/** Tender totals, step 1: each receipt's sales type, type, discount and amount paid, from the register. */
export function registerRowsSql(schema: string, c: Columns, x: BillingQuery): SqlStatement {
  const R = c.register;
  const params: SqlStatement['params'] = {};
  registerRange(x, params);
  return {
    text: `SELECT ${ref('r', R.store)} AS store, ${ref('r', R.receipt)} AS receipt, CONVERT(varchar(10), ${ref('r', R.date)}, 23) AS d,
  ${ref('r', R.salesType)} AS salesType, ${ref('r', R.type)} AS txnType,
  ${col('r', R.discount ?? null)} AS discount, ${col('r', R.payment ?? null)} AS paid
FROM ${table(schema, R.table)} r
WHERE ${ref('r', R.date)} >= @regFrom AND ${ref('r', R.date)} < @regToNext${storeFilter('r', R.store, x.stores, params, 's')};`,
    params,
  };
}

/** Tender totals, step 2: the payments (only the columns needed to add them up). */
export function paymentRowsSql(schema: string, c: Columns, x: BillingQuery): SqlStatement {
  const P = c.payments;
  const params: SqlStatement['params'] = { from: sqlDate(x.from), toNext: sqlDate(nextDay(x.to)) };
  return {
    text: `SELECT ${ref('p', P.store)} AS store, ${ref('p', P.receipt)} AS receipt,
  ${ref('p', P.tender)} AS tenderType, ${ref('p', P.tenderCode)} AS tenderCode, ${ref('p', P.amount)} AS amount
FROM ${table(schema, P.table)} p
WHERE ${ref('p', P.date)} >= @from AND ${ref('p', P.date)} < @toNext${storeFilter('p', P.store, x.stores, params, 's')};`,
    params,
  };
}

/** Transactions: payments one by one, with the sales type from the register (read once and joined). */
export function transactionsSql(schema: string, c: Columns, x: PagedQuery): SqlStatement {
  const P = c.payments;
  const R = c.register;
  const params: SqlStatement['params'] = { from: sqlDate(x.from), toNext: sqlDate(nextDay(x.to)), offset: x.offset, take: x.take };
  registerRange(x, params);
  let w = `${ref('p', P.date)} >= @from AND ${ref('p', P.date)} < @toNext${storeFilter('p', P.store, x.stores, params, 's')}`;
  if (x.search) {
    params.search = likeParam(x.search);
    w += ` AND (${ref('p', P.receipt)} LIKE @search OR CAST(${ref('p', P.transactionNo)} AS nvarchar(50)) LIKE @search)`;
  }
  // One register row per receipt (the latest), so a receipt listed twice never doubles a payment.
  return {
    text: `WITH reg AS (
  SELECT ${ref('r', R.store)} AS store, ${ref('r', R.receipt)} AS receipt,
    ${ref('r', R.salesType)} AS salesType, ${col('r', R.serviceFlow)} AS serviceFlow, ${ref('r', R.type)} AS txnType,
    ROW_NUMBER() OVER (PARTITION BY ${ref('r', R.store)}, ${ref('r', R.receipt)} ORDER BY ${ref('r', R.date)} DESC) AS n
  FROM ${table(schema, R.table)} r
  WHERE ${ref('r', R.date)} >= @regFrom AND ${ref('r', R.date)} < @regToNext${storeFilter('r', R.store, x.stores, params, 's')}
)
SELECT ${ref('p', P.transactionNo)} AS transactionNo, ${ref('p', P.store)} AS store, ${ref('p', P.receipt)} AS receipt,
  CONVERT(varchar(10), ${ref('p', P.date)}, 23) AS date, CONVERT(varchar(8), ${ref('p', P.time)}, 108) AS time,
  ${ref('p', P.tender)} AS tenderType, ${ref('p', P.tenderCode)} AS tenderCode, ${ref('p', P.amount)} AS amount,
  ${col('p', P.currency)} AS currency, ${col('p', P.amountInCurrency)} AS amountInCurrency,
  reg.salesType, reg.serviceFlow, reg.txnType
FROM ${table(schema, P.table)} p
LEFT JOIN reg ON reg.n = 1 AND reg.store = ${ref('p', P.store)} AND reg.receipt = ${ref('p', P.receipt)}
WHERE ${w}
ORDER BY ${ref('p', P.date)}, ${ref('p', P.time)}, ${ref('p', P.receipt)}, ${ref('p', P.transactionNo)}
OFFSET @offset ROWS FETCH NEXT @take ROWS ONLY;`,
    params,
  };
}

/** Items: one by one. */
export function itemsSql(schema: string, c: Columns, x: PagedQuery): SqlStatement {
  const I = c.items;
  const params: SqlStatement['params'] = { from: sqlDate(x.from), toNext: sqlDate(nextDay(x.to)), offset: x.offset, take: x.take };
  let w = `${ref('i', I.date)} >= @from AND ${ref('i', I.date)} < @toNext${storeFilter('i', I.store, x.stores, params, 's')}`;
  if (x.search) {
    params.search = likeParam(x.search);
    w += ` AND (${ref('i', I.receipt)} LIKE @search OR ${ref('i', I.itemNo)} LIKE @search)`;
  }
  return {
    text: `SELECT ${ref('i', I.store)} AS store, ${ref('i', I.terminal)} AS terminal, ${ref('i', I.receipt)} AS receipt, ${ref('i', I.itemNo)} AS itemNo,
  ${col('i', I.category)} AS category, ${col('i', I.product)} AS product, ${col('i', I.unitPrice)} AS unitPrice, ${col('i', I.netPrice)} AS netPrice,
  ${col('i', I.quantity)} AS quantity, ${col('i', I.discountPct)} AS discountPct, ${col('i', I.discountAmount)} AS discountAmount,
  CONVERT(varchar(10), ${ref('i', I.date)}, 23) AS date, CONVERT(varchar(8), ${ref('i', I.time)}, 108) AS time, ${col('i', I.total)} AS total
FROM ${table(schema, I.table)} i
WHERE ${w}
ORDER BY ${ref('i', I.date)}, ${ref('i', I.time)}, ${ref('i', I.receipt)}
OFFSET @offset ROWS FETCH NEXT @take ROWS ONLY;`,
    params,
  };
}
