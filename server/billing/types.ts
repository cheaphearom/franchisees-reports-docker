import type { ItemRow, Page, TenderTotal, TransactionRow } from '../../shared/billing.js';

export interface BillingQuery {
  from: string;
  to: string;
  /** Store numbers (the store codes), null = all stores */
  stores: string[] | null;
}

export interface BillingPageQuery extends BillingQuery {
  search: string;
  page: number;
  pageSize: number;
}

/** Where the billing reports (Sheets 1–4) come from: SQL Server in production, made-up data in the demo. */
export interface BillingSource {
  name: string;
  tenderTotals(q: BillingQuery): Promise<TenderTotal[]>;
  transactions(q: BillingPageQuery): Promise<Page<TransactionRow>>;
  items(q: BillingPageQuery): Promise<Page<ItemRow>>;
}
