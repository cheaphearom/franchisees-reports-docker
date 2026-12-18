import type { ItemRow } from '../../../shared/billing';
import { itemsWorkbook } from '../../../shared/billingWorkbook';
import { api } from '@/lib/api';
import { formatMoney } from '@/lib/utils';
import { RowsPage, type Column } from './RowsPage';

const COLUMNS: Column<ItemRow>[] = [
  { label: 'Date / time', cell: (r) => <>{r.date} <span className="text-slate-500">{r.time.slice(0, 5)}</span></> },
  { label: 'Store', cell: (r) => r.store },
  { label: 'Terminal', cell: (r) => r.terminal },
  { label: 'Receipt No.', cell: (r) => <span className="font-mono text-[11px]">{r.receipt}</span> },
  { label: 'Item No.', cell: (r) => r.itemNo },
  { label: 'Category', cell: (r) => r.category ?? '–' },
  { label: 'Product', cell: (r) => r.product ?? '–' },
  { label: 'Unit price', right: true, cell: (r) => formatMoney(r.unitPrice) },
  { label: 'Net amount', right: true, cell: (r) => formatMoney(r.netPrice) },
  { label: 'Qty', right: true, cell: (r) => r.quantity },
  { label: 'Disc. %', right: true, cell: (r) => (r.discountPct ? `${r.discountPct}%` : '–') },
  { label: 'Disc. $', right: true, cell: (r) => (r.discountAmount ? formatMoney(r.discountAmount) : '–') },
  { label: 'Total', right: true, cell: (r) => <span className="font-medium">{formatMoney(r.total)}</span> },
];

/** Sheet 4: every item sold, with price, discount and total. */
export function ItemsPage() {
  return (
    <RowsPage
      kind="items"
      title="Items sold"
      note="Every item on every receipt, with discounts"
      what="Items"
      searchPlaceholder="Receipt or item no."
      fetch={api.billing.items}
      columns={COLUMNS}
      workbook={itemsWorkbook}
    />
  );
}
