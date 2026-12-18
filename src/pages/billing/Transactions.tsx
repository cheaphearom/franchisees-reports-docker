import { collectionOf, isTopup, salesTypeOf, type TransactionRow } from '../../../shared/billing';
import { transactionsWorkbook } from '../../../shared/billingWorkbook';
import { Badge } from '@/components/ui';
import { api } from '@/lib/api';
import { formatMoney } from '@/lib/utils';
import { RowsPage, type Column } from './RowsPage';

const COLUMNS: Column<TransactionRow>[] = [
  { label: 'Date / time', cell: (r) => <>{r.date} <span className="text-slate-500">{r.time.slice(0, 5)}</span></> },
  { label: 'Store', cell: (r) => r.store },
  { label: 'Receipt No.', cell: (r) => <span className="font-mono text-[11px]">{r.receipt}</span> },
  { label: 'Trans.', right: true, cell: (r) => r.transactionNo },
  { label: 'Tender type', cell: (r) => r.tenderType },
  { label: 'Amount', right: true, cell: (r) => formatMoney(r.amount) },
  { label: 'Currency', cell: (r) => r.currency ?? '–' },
  { label: 'In currency', right: true, cell: (r) => (r.amountInCurrency === null ? '–' : r.amountInCurrency.toLocaleString('en-US', r.currency === 'KHR' ? { maximumFractionDigits: 0 } : { minimumFractionDigits: 2, maximumFractionDigits: 2 })) },
  { label: 'Sales type', cell: (r) => salesTypeOf(r.salesType) },
  { label: 'Type', cell: (r) => (isTopup(r) ? <Badge className="bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200">TOPUP</Badge> : (r.txnType ?? '–')) },
  { label: 'Collects', cell: (r) => collectionOf(r.tenderType) },
];

/** Sheet 3: every payment, with the receipt's sales type and who collects the money. */
export function TransactionsPage() {
  return (
    <RowsPage
      kind="transactions"
      title="Transactions by receipt"
      note="Every payment, with the sales type from the receipt"
      what="Payments"
      searchPlaceholder="Receipt or transaction no."
      fetch={api.billing.transactions}
      columns={COLUMNS}
      workbook={transactionsWorkbook}
    />
  );
}
