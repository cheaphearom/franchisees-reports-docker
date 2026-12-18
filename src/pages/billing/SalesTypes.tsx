import { CircleDollarSign, Percent, Wallet } from 'lucide-react';
import { salesTypeSummary } from '../../../shared/billing';
import { billingFileName, salesTypeWorkbook } from '../../../shared/billingWorkbook';
import { ExportExcelButton, useExcelExport } from '@/components/ExportExcel';
import { Highlights } from '@/components/Highlights';
import { Card, CardContent, CardHeader, CardTitle, ErrorNote } from '@/components/ui';
import { formatInt, formatMoney } from '@/lib/utils';
import { BillingFilterBar, PageHeader } from './shared';
import { BillingSkeleton, useTenderTotals } from './TenderTypes';
import { VatTable, type VatRow } from './VatTable';

/** Sheet 2: sales by sales type (Brown App, Delivery partner, Dine-in, Take-away), then top-ups. */
export function SalesTypesPage() {
  const { f, q, problem, storeLabel } = useTenderTotals();
  const excel = useExcelExport();
  const s = q.data ? salesTypeSummary(q.data.data) : null;

  const rows: VatRow[] = s
    ? [
        ...s.lines.map((line): VatRow => ({ kind: 'line', line, share: s.total.incl ? line.incl / s.total.incl : 0 })),
        { kind: 'total', line: s.total },
        { kind: 'muted', line: s.topup },
        { kind: 'grand', line: s.grandTotal },
      ]
    : [];

  const exportExcel = () => excel.run(async () => {
    if (!q.data) return;
    const { exportBilling } = await import('@/lib/exportExcel');
    await exportBilling(billingFileName('sales-types', f.from, f.to, f.store), salesTypeWorkbook(q.data.data, { from: f.from, to: f.to, store: storeLabel }));
  });

  return (
    <div>
      <PageHeader title="Sales by sales type" note="Brown App, Delivery partner, Dine-in, Take-away, and top-ups">
        <ExportExcelButton busy={excel.busy} disabled={!q.data} onClick={exportExcel} title="Download this table as an Excel file" />
      </PageHeader>
      <BillingFilterBar loading={q.isFetching} />
      <ErrorNote error={problem ?? q.error} />
      <ErrorNote error={excel.error} />
      {!s && q.isLoading && <BillingSkeleton />}
      {s && (
        <div className={q.isFetching ? 'space-y-5 opacity-50 transition-opacity' : 'space-y-5'}>
          <Highlights items={[
            { icon: Wallet, label: 'Total sales incl. VAT', value: formatMoney(s.total.incl), note: `${formatInt(s.total.payments)} payments` },
            { icon: Percent, label: 'VAT 10%', value: formatMoney(s.total.vat ?? 0), note: `Excl. VAT ${formatMoney(s.total.excl ?? 0)}` },
            { icon: CircleDollarSign, label: 'Top-ups (not sales)', value: formatMoney(s.topup.incl), note: `${formatInt(s.topup.payments)} payments · no VAT` },
          ]} />
          <Card>
            <CardHeader>
              <CardTitle>Sales by sales type</CardTitle>
              <p className="text-sm text-slate-500">The sales type comes from the receipt in the transaction register. VAT is the amount ÷ 11. Top-ups have no VAT.</p>
            </CardHeader>
            <CardContent className="px-0 pb-2">
              <VatTable first="Sales type" rows={rows} showShare />
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
