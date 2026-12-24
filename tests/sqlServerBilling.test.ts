import { describe, expect, it } from 'vitest';
import { billingFromEnv } from '../server/billing/index.js';
import { BillingSourceError } from '../server/billing/rows.js';
import { DEFAULT_COLUMNS, itemsSql, likeParam, mergeColumns, nextDay, paymentRowsSql, quoteName, registerRowsSql, transactionsSql, type SqlStatement } from '../server/billing/sql.js';
import { SqlServerBilling, tenderName, type RunQuery } from '../server/billing/sqlServer.js';

type Row = Record<string, unknown>;

/** A stand-in SQL Server: answers by which table the statement reads. */
function fake(tables: { names?: Row[]; register?: Row[]; payments?: Row[]; page?: Row[] }) {
  const calls: SqlStatement[] = [];
  const run: RunQuery = async (s, onRow) => {
    calls.push(s);
    const rows = s.text.includes('[tenderTypeNames]') ? tables.names ?? []
      : s.text.includes('OFFSET') ? (tables.page ?? []).slice(0, Number(s.params.take))
      : s.text.includes('FROM [dbo].[TransactionRegisters]') ? tables.register ?? []
      : tables.payments ?? [];
    if (onRow) { rows.forEach(onRow); return []; }
    return rows;
  };
  return { calls, billing: new SqlServerBilling({ run }) };
}

describe('tender totals from SQL Server', () => {
  it('adds up payments by tender name and the receipt sales type', async () => {
    const { calls, billing } = fake({
      names: [{ code: '01', name: 'Cash KHR' }, { code: '11', name: 'ABA QR USD' }],
      register: [
        { store: 'F001 ', receipt: 'R1', d: '2026-12-01', salesType: 'DINEIN', txnType: 'SALE', discount: -2, paid: 10 },
        // the same receipt twice: the latest row wins, nothing is counted twice
        { store: 'F001', receipt: 'R2', d: '2026-11-30', salesType: 'DINEIN', txnType: 'SALE', discount: 9, paid: 5 },
        // amount paid not known: the whole discount goes to the first payment
        { store: 'F001', receipt: 'R2', d: '2026-12-01', salesType: 'DELIVERY', txnType: 'SALE', discount: 1, paid: 0 },
      ],
      payments: [
        { store: 'F001', receipt: 'R1', tenderType: null, tenderCode: '1', amount: 10.1 },
        { store: 'F001', receipt: 'R1', tenderType: null, tenderCode: '01', amount: -0.1 },
        { store: 'F001', receipt: 'R2', tenderType: null, tenderCode: '11', amount: 5 },
        { store: 'F001', receipt: 'R9', tenderType: 'Grab', tenderCode: '31', amount: 2.5 },
        { store: 'F001', receipt: 'R9', tenderType: null, tenderCode: '77', amount: 1 },
      ],
    });
    expect(await billing.tenderTotals({ from: '2026-12-01', to: '2026-12-01', stores: ['F001', 'F002'] })).toEqual([
      { tenderType: '77', salesType: null, txnType: null, payments: 1, amount: 1, discount: 0 },
      { tenderType: 'ABA QR USD', salesType: 'DELIVERY', txnType: 'SALE', payments: 1, amount: 5, discount: 1 },
      // discount 2 on a receipt paid 10: shared by amount (10.10 and the -0.10 change line)
      { tenderType: 'Cash KHR', salesType: 'DINEIN', txnType: 'SALE', payments: 2, amount: 10, discount: 2 },
      { tenderType: 'Grab', salesType: null, txnType: null, payments: 1, amount: 2.5, discount: 0 },
    ]);
    const reg = calls.find((c) => c.text.includes('TransactionRegisters'))!;
    expect(reg.params).toEqual({ regFrom: '20261130', regToNext: '20261203', s0: 'F001', s1: 'F002' });
    expect(reg.text).toContain('r.[Store_No] IN (@s0, @s1)');
  });

  it('turns SQL Server failures into a plain message for the page', async () => {
    const billing = new SqlServerBilling({ run: async () => { throw new BillingSourceError(500, 'SQL Server query failed: Invalid column name'); } });
    await expect(billing.tenderTotals({ from: '2026-12-01', to: '2026-12-01', stores: null })).rejects.toBeInstanceOf(BillingSourceError);
  });
});

describe('pages from SQL Server', () => {
  it('pages with one extra row to know whether there is more', async () => {
    const row = { store: 'F001', receipt: 'R1', itemNo: '10001', unitPrice: 2.5, quantity: -1, total: 2.5, date: '2026-12-01', time: '08:00:00' };
    const { calls, billing } = fake({ page: [row, row, row] });
    const p = await billing.items({ from: '2026-12-01', to: '2026-12-01', stores: null, search: 'R1', page: 2, pageSize: 2 });
    expect(p).toMatchObject({ page: 2, pageSize: 2, count: 2, hasMore: true });
    expect(calls[0].params).toMatchObject({ offset: 2, take: 3, search: '%R1%' });
  });

  it('names tenders on transactions too', async () => {
    const { billing } = fake({ names: [{ code: '11', name: 'ABA QR USD' }], page: [{ transactionNo: 5, store: 'F001', receipt: 'R1', tenderType: null, tenderCode: '011', amount: 3 }] });
    const p = await billing.transactions({ from: '2026-12-01', to: '2026-12-01', stores: null, search: '', page: 1, pageSize: 50 });
    expect(p.data[0].tenderType).toBe('ABA QR USD');
  });

  it('uses SQL Server when MSSQL_SERVER is set, else none', () => {
    expect(billingFromEnv({})).toBeUndefined();
    const direct = { MSSQL_SERVER: '192.168.1.10', MSSQL_DATABASE: 'db', MSSQL_USER: 'u', MSSQL_PASSWORD: 'p' };
    expect(billingFromEnv(direct)?.name).toBe('sqlserver');
    expect(() => billingFromEnv({ MSSQL_SERVER: 'x' })).toThrow(/MSSQL_DATABASE/);
    expect(() => billingFromEnv({ ...direct, MSSQL_COLUMNS: '{"items":{"nope":"x"}}' })).toThrow(/not a known column/);
  });
});

describe('report SQL', () => {
  it('reads only the columns needed for the totals, with dates as parameters', () => {
    const s = paymentRowsSql('dbo', DEFAULT_COLUMNS, { from: '2026-12-01', to: '2026-12-31', stores: [] });
    expect(s.text).toContain('p.[Tender_Type] AS tenderCode');
    expect(s.text).not.toContain('IN (');
    expect(s.params).toEqual({ from: '20261201', toNext: '20270101' });
    expect(registerRowsSql('dbo', DEFAULT_COLUMNS, { from: '2026-12-01', to: '2026-12-01', stores: [] }).params).toEqual({ regFrom: '20261130', regToNext: '20261203' });
  });

  it('joins one register row per receipt for transactions, and adds columns for the item total', () => {
    const t = transactionsSql('dbo', DEFAULT_COLUMNS, { from: '2026-12-01', to: '2026-12-01', stores: ['F001'], search: '', offset: 0, take: 51 });
    expect(t.text).toContain('ROW_NUMBER() OVER (PARTITION BY r.[Store_No], r.[Receipt_No]');
    expect(t.text).toContain('LEFT JOIN reg ON reg.n = 1');
    const i = itemsSql('dbo', DEFAULT_COLUMNS, { from: '2026-12-01', to: '2026-12-01', stores: [], search: '', offset: 0, take: 3 });
    expect(i.text).toContain('(ISNULL(i.[Net_Amount], 0) + ISNULL(i.[VAT_Amount], 0)) AS total');
    expect(i.text).toContain('NULL AS category');
  });

  it('includes the whole last day', () => {
    expect(nextDay('2026-11-30')).toBe('2026-12-01');
    expect(nextDay('2026-12-31')).toBe('2027-01-01');
  });

  it('searches with LIKE as a parameter, wildcards taken literally', () => {
    expect(likeParam("50%_off'[")).toBe("%50[%][_]off'[[]%");
    const s = itemsSql('dbo', DEFAULT_COLUMNS, { from: '2026-11-01', to: '2026-11-01', stores: [], search: "x' OR 1=1", offset: 0, take: 3 });
    expect(s.text).toContain('LIKE @search');
    expect(s.text).not.toContain('OR 1=1');
    expect(s.params.search).toBe("%x' OR 1=1%");
  });

  it('refuses unknown or unsafe column names', () => {
    expect(quoteName('Receipt No.')).toBe('[Receipt No.]');
    expect(mergeColumns({ payments: { receipt: 'Receipt No_' } }).payments.receipt).toBe('Receipt No_');
    expect(mergeColumns({ items: { category: 'Item_Category' } }).items.category).toBe('Item_Category');
    expect(() => mergeColumns({ payments: { nope: 'x' } })).toThrow(/not a known column/);
    expect(() => mergeColumns({ payments: { store: null } })).toThrow(/one column name/);
    expect(() => mergeColumns({ items: { total: 'Total]; DROP TABLE x' } })).toThrow();
    expect(() => mergeColumns({ items: { total: ['a--b'] } })).toThrow();
  });

  it('finds a tender name by code, with or without leading zeros', () => {
    const names = new Map([['01', 'Cash KHR'], ['1', 'Cash KHR']]);
    expect(tenderName(' ', '001', names)).toBe('Cash KHR');
    expect(tenderName('Own name', '01', names)).toBe('Own name');
    expect(tenderName(null, '99', names)).toBe('99');
  });
});
