// "Export to Excel" on the billing pages, laid out like the sample sheets.
import { collectionOf, grossOf, salesTypeOf, salesTypeSummary, tenderSummary, type ItemRow, type TenderTotal, type TransactionRow, type VatLine } from './billing.js';
import type { Cell, Sheet, Style } from './xlsx.js';

export interface BillingExportInfo {
  from: string;
  to: string;
  /** The store picked, e.g. "F001 · Riverside"; left out = all stores */
  store?: string;
  /** Search the rows were limited to, if any */
  search?: string;
  createdAt?: Date;
}

const period = (from: string, to: string) => (from === to ? from : `${from} to ${to}`);

function header(title: string, i: BillingExportInfo, extra?: string): Cell[][] {
  const made = (i.createdAt ?? new Date()).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });
  return [
    [{ v: title, s: 'title' }],
    [{ v: `${period(i.from, i.to)} · ${i.store ?? 'all stores'}${i.search ? ` · search “${i.search}”` : ''}`, s: 'note' }],
    [{ v: `${extra ? `${extra} ` : ''}Exported ${made}.`, s: 'note' }],
    [],
  ];
}

const head = (labels: string[], rightFrom: number): Cell[] => labels.map((v, k) => ({ v, s: k >= rightFrom ? 'headRight' : 'head' }));

function vatRow(l: VatLine, total = false): Cell[] {
  const s = (base: 'text' | 'int' | 'money'): Style => (total ? (`${base}Total` as Style) : base);
  return [{ v: l.label, s: s('text') }, { v: l.payments, s: s('int') }, { v: l.incl, s: s('money') }, { v: l.vat, s: s('money') }, { v: l.excl, s: s('money') }];
}

const VAT_HEAD = ['Payments', 'Net amount incl. VAT', 'VAT 10%', 'Net amount excl. VAT'];

/** Sheet 1: bills, gross sale, discount, VAT and net sales per tender type, the grand total, then top-ups. */
export function tenderWorkbook(rows: TenderTotal[], i: BillingExportInfo): Sheet[] {
  const s = tenderSummary(rows);
  const out: Cell[][] = [
    ...header('Daily Sale Summary', i, 'Gross sale − discount − VAT = total net sales. Brown Point has no VAT. Top-ups are not sales.'),
    head(['Tender type', 'Bill per Day', 'Gross sale', 'Discount', 'VAT 10%', 'Total Net Sales'], 1),
  ];
  const row = (l: VatLine, total = false): Cell[] => {
    const st = (base: 'text' | 'int' | 'money'): Style => (total ? (`${base}Total` as Style) : base);
    return [{ v: l.label, s: st('text') }, { v: l.payments, s: st('int') }, { v: grossOf(l), s: st('money') }, { v: l.discount ?? 0, s: st('money') }, { v: l.vat, s: st('money') }, { v: l.excl, s: st('money') }];
  };
  for (const l of s.lines) out.push(row(l));
  out.push(row(s.grandTotal, true));
  out.push([{ v: 'Top-up (not sale)', s: 'text' }, { v: s.topups.payments, s: 'int' }, { v: s.topups.amount, s: 'money' }, { v: null, s: 'money' }, { v: null, s: 'money' }, { v: null, s: 'money' }]);
  return [{ name: 'Daily Sale Summary', cols: [34, 13, 16, 14, 14, 18], rows: out }];
}

/** Sheet 2: sales by sales type, then top-ups and the grand total. */
export function salesTypeWorkbook(rows: TenderTotal[], i: BillingExportInfo): Sheet[] {
  const s = salesTypeSummary(rows);
  const out: Cell[][] = [...header('Sales by sales type', i, 'VAT = amount ÷ 11, on every sale. Top-ups are not sales: no VAT.'), head(['Sales type', ...VAT_HEAD], 1)];
  for (const l of s.lines) out.push(vatRow(l));
  out.push(vatRow(s.total, true), vatRow(s.topup), vatRow(s.grandTotal, true));
  return [{ name: 'Sales types', cols: [26, 11, 22, 14, 22], rows: out }];
}

/** Sheet 3: one row per payment. */
export function transactionsWorkbook(rows: TransactionRow[], i: BillingExportInfo): Sheet[] {
  const out: Cell[][] = [
    ...header('Transactions by receipt', i, `${rows.length} payments.`),
    head(['Date', 'Time', 'Store No.', 'Receipt No.', 'Transaction No.', 'Tender type', 'Amount tendered', 'Currency', 'Amount in currency', 'Sales type', 'Service flow', 'Type', 'Collection'], 99),
  ];
  for (const r of rows) {
    out.push([r.date, r.time, r.store, r.receipt, r.transactionNo, r.tenderType, { v: r.amount, s: 'money' }, r.currency, r.amountInCurrency,
      salesTypeOf(r.salesType), r.serviceFlow, r.txnType, collectionOf(r.tenderType)]);
  }
  return [{ name: 'Transactions', cols: [11, 9, 9, 26, 14, 22, 16, 9, 18, 18, 14, 8, 11], rows: out }];
}

/** Sheet 4: one row per item. */
export function itemsWorkbook(rows: ItemRow[], i: BillingExportInfo): Sheet[] {
  const out: Cell[][] = [
    ...header('Items sold', i, `${rows.length} item lines.`),
    head(['Date', 'Time', 'Store No.', 'POS Terminal No.', 'Receipt No.', 'Item No.', 'Item category', 'Retail product', 'Unit price', 'Net amount', 'Quantity', 'Discount %', 'Discount amount', 'Total'], 99),
  ];
  for (const r of rows) {
    out.push([r.date, r.time, r.store, r.terminal, r.receipt, r.itemNo, r.category, r.product, { v: r.unitPrice, s: 'money' }, { v: r.netPrice, s: 'money' },
      r.quantity, r.discountPct, { v: r.discountAmount, s: 'money' }, { v: r.total, s: 'money' }]);
  }
  return [{ name: 'Items', cols: [11, 9, 9, 16, 26, 10, 14, 14, 11, 11, 9, 11, 15, 11], rows: out }];
}

export const billingFileName = (kind: string, from: string, to: string, store?: string) =>
  `${kind}${store ? `-${store}` : ''}-${from === to ? from : `${from}-to-${to}`}.xlsx`;
