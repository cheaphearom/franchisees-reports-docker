// Shared by the report sources: the error they throw, and turning raw rows into the report types.
import type { ItemRow, TenderTotal, TransactionRow } from '../../shared/billing.js';

/** status 0: the database could not be reached; otherwise it answered with an error. */
export class BillingSourceError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

const num = (v: unknown) => (v === null || v === undefined || v === '' ? 0 : Number(v));
const str = (v: unknown) => (v === null || v === undefined ? '' : String(v));
const opt = (v: unknown) => (v === null || v === undefined || v === '' ? null : String(v).trim());

// Rows as SQL Server returns them -> the report types.
export const toTenderTotal = (x: Record<string, unknown>): TenderTotal => ({
  tenderType: str(x.tenderType).trim(), salesType: opt(x.salesType), txnType: opt(x.txnType), payments: num(x.payments), amount: num(x.amount), discount: num(x.discount),
});
export const toTransaction = (x: Record<string, unknown>): TransactionRow => ({
  transactionNo: x.transactionNo as string | number, store: str(x.store).trim(), receipt: str(x.receipt).trim(), date: str(x.date), time: str(x.time),
  tenderType: str(x.tenderType).trim(), amount: num(x.amount), currency: opt(x.currency),
  amountInCurrency: x.amountInCurrency === null || x.amountInCurrency === undefined ? null : num(x.amountInCurrency),
  salesType: opt(x.salesType), serviceFlow: opt(x.serviceFlow), txnType: opt(x.txnType),
});
export const toItem = (x: Record<string, unknown>): ItemRow => ({
  store: str(x.store).trim(), terminal: str(x.terminal).trim(), receipt: str(x.receipt).trim(), itemNo: str(x.itemNo).trim(), category: opt(x.category), product: opt(x.product),
  unitPrice: num(x.unitPrice), netPrice: num(x.netPrice), quantity: num(x.quantity), discountPct: num(x.discountPct), discountAmount: num(x.discountAmount),
  date: str(x.date), time: str(x.time), total: num(x.total),
});
