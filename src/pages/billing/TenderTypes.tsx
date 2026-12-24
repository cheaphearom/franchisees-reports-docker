import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { BadgePercent, Receipt, Wallet } from 'lucide-react';
import { grossOf, tenderSummary } from '../../../shared/billing';
import { billingFileName, tenderWorkbook } from '../../../shared/billingWorkbook';
import { ExportExcelButton, useExcelExport } from '@/components/ExportExcel';
import { Highlights } from '@/components/Highlights';
import { Card, CardContent, CardHeader, CardTitle, ErrorNote, Skeleton, Table, Td, Th } from '@/components/ui';
import { api } from '@/lib/api';
import { formatInt, formatMoney } from '@/lib/utils';
import { BillingFilterBar, PageHeader, rangeProblem, useBillingFilters, useStoreLabel } from './shared';

/** The payment totals behind Sheets 1 and 2 (same query key, so moving between the two pages does not reload). */
export function useTenderTotals() {
  const [f] = useBillingFilters();
  const problem = rangeProblem(f.from, f.to);
  const q = useQuery({
    queryKey: ['billing-totals', f.from, f.to, f.store],
    queryFn: () => api.billing.tenderTotals({ from: f.from, to: f.to, store: f.store || undefined }),
    placeholderData: keepPreviousData,
    enabled: !problem,
  });
  const storeLabel = useStoreLabel(f.store);
  return { f, q, problem, storeLabel };
}

export function BillingSkeleton() {
  return (
    <div className="space-y-5" aria-hidden>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{[0, 1, 2].map((k) => <Skeleton key={k} className="h-[70px] rounded-xl" />)}</div>
      <Skeleton className="h-96 rounded-xl" />
    </div>
  );
}

const money = (n: number | null | undefined) => (n === null || n === undefined ? '–' : formatMoney(n));

/** Sheet 1: sales by tender type: bills, gross sale, discount, VAT and net sales; then top-ups (not sales). */
export function TenderTypesPage() {
  const { f, q, problem, storeLabel } = useTenderTotals();
  const excel = useExcelExport();
  const s = q.data ? tenderSummary(q.data.data) : null;

  const exportExcel = () => excel.run(async () => {
    if (!q.data) return;
    const { exportBilling } = await import('@/lib/exportExcel');
    await exportBilling(billingFileName('daily-sale-summary', f.from, f.to, f.store), tenderWorkbook(q.data.data, { from: f.from, to: f.to, store: storeLabel }));
  });

  return (
    <div>
      <PageHeader title="Daily Sale Summary">
        <ExportExcelButton busy={excel.busy} disabled={!q.data} onClick={exportExcel} title="Download this table as an Excel file" />
      </PageHeader>
      <BillingFilterBar loading={q.isFetching} />
      <ErrorNote error={problem ?? q.error} />
      <ErrorNote error={excel.error} />
      {!s && q.isLoading && <BillingSkeleton />}
      {s && (
        <div className={q.isFetching ? 'space-y-5 opacity-50 transition-opacity' : 'space-y-5'}>
          <Highlights items={[
            { icon: Receipt, label: 'Total Sales', value: formatMoney(grossOf(s.grandTotal)), note: `${formatInt(s.grandTotal.payments)} bills` },
            { icon: BadgePercent, label: 'Sales Discount', value: formatMoney(s.grandTotal.discount ?? 0), note: 'given on the bills' },
            { icon: Wallet, label: 'Total Net Sales', value: formatMoney(s.grandTotal.excl ?? 0), note: 'after discount and VAT' },
          ]} />
          <Card>
            <CardHeader>
              <CardTitle>Sales by tender type</CardTitle>
            </CardHeader>
            <CardContent className="px-0 pb-2">
              <Table>
                <thead>
                  <tr>
                    <Th>Tender type</Th>
                    <Th className="text-right">Bill per Day</Th>
                    <Th className="text-right">Gross sale</Th>
                    <Th className="text-right">Discount</Th>
                    <Th className="text-right">VAT 10%</Th>
                    <Th className="text-right">Total Net Sales</Th>
                  </tr>
                </thead>
                <tbody>
                  {s.lines.map((l) => (
                    <tr key={l.label}>
                      <Td className="pl-6">{l.label}</Td>
                      <Td className="text-right tabular-nums">{formatInt(l.payments)}</Td>
                      <Td className="text-right tabular-nums">{formatMoney(grossOf(l))}</Td>
                      <Td className="text-right tabular-nums text-rose-700 dark:text-rose-300">{l.discount ? formatMoney(l.discount) : '–'}</Td>
                      <Td className="text-right tabular-nums">{money(l.vat)}</Td>
                      <Td className="text-right tabular-nums">{money(l.excl)}</Td>
                    </tr>
                  ))}
                  <tr className="bg-ink/10 font-bold">
                    <Td>GRAND TOTAL</Td>
                    <Td className="text-right tabular-nums">{formatInt(s.grandTotal.payments)}</Td>
                    <Td className="text-right tabular-nums">{formatMoney(grossOf(s.grandTotal))}</Td>
                    <Td className="text-right tabular-nums text-rose-700 dark:text-rose-300">{formatMoney(s.grandTotal.discount ?? 0)}</Td>
                    <Td className="text-right tabular-nums">{money(s.grandTotal.vat)}</Td>
                    <Td className="text-right tabular-nums">{money(s.grandTotal.excl)}</Td>
                  </tr>
                  <tr className="text-slate-500">
                    <Td>Top-up (not sale)</Td>
                    <Td className="text-right tabular-nums">{formatInt(s.topups.payments)}</Td>
                    <Td className="text-right tabular-nums">{formatMoney(s.topups.amount)}</Td>
                    <Td className="text-right">–</Td>
                    <Td className="text-right">–</Td>
                    <Td className="text-right">–</Td>
                  </tr>
                </tbody>
              </Table>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
