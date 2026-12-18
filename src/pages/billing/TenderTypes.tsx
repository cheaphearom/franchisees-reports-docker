import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Building2, Receipt, User, Wallet } from 'lucide-react';
import { tenderSummary } from '../../../shared/billing';
import { billingFileName, tenderWorkbook } from '../../../shared/billingWorkbook';
import { ExportExcelButton, useExcelExport } from '@/components/ExportExcel';
import { Highlights } from '@/components/Highlights';
import { Card, CardContent, CardHeader, CardTitle, ErrorNote, Skeleton } from '@/components/ui';
import { api } from '@/lib/api';
import { formatInt, formatMoney } from '@/lib/utils';
import { BillingFilterBar, PageHeader, rangeProblem, useBillingFilters, useStoreLabel } from './shared';
import { VatTable, type VatRow } from './VatTable';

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

/** Sheet 1: sales by tender type, grouped by who collects the money (Company / Individual). */
export function TenderTypesPage() {
  const { f, q, problem, storeLabel } = useTenderTotals();
  const excel = useExcelExport();
  const s = q.data ? tenderSummary(q.data.data) : null;
  const total = (c: string) => s?.groups.find((g) => g.collection === c)?.total;

  const rows: VatRow[] = s
    ? s.groups.flatMap((g): VatRow[] => [
        { kind: 'group', label: g.collection === 'Not set' ? 'Not set: add these to the Company or Individual list' : g.collection },
        ...g.lines.map((line): VatRow => ({ kind: 'line', line })),
        { kind: 'total', line: g.total },
      ]).concat([{ kind: 'grand', line: s.grandTotal }])
    : [];

  const exportExcel = () => excel.run(async () => {
    if (!q.data) return;
    const { exportBilling } = await import('@/lib/exportExcel');
    await exportBilling(billingFileName('daily-sales-summary', f.from, f.to, f.store), tenderWorkbook(q.data.data, { from: f.from, to: f.to, store: storeLabel }));
  });

  return (
    <div>
      <PageHeader title="Daily sales summary" note="Sales by tender type, and who collects the money: Company or Individual">
        <ExportExcelButton busy={excel.busy} disabled={!q.data} onClick={exportExcel} title="Download this table as an Excel file" />
      </PageHeader>
      <BillingFilterBar loading={q.isFetching} />
      <ErrorNote error={problem ?? q.error} />
      <ErrorNote error={excel.error} />
      {!s && q.isLoading && <BillingSkeleton />}
      {s && (
        <div className={q.isFetching ? 'space-y-5 opacity-50 transition-opacity' : 'space-y-5'}>
          <Highlights items={[
            { icon: Building2, label: 'Company collects', value: formatMoney(total('Company')?.incl ?? 0), note: `${formatInt(total('Company')?.payments ?? 0)} payments, incl. VAT` },
            { icon: User, label: 'Individual collects', value: formatMoney(total('Individual')?.incl ?? 0), note: `${formatInt(total('Individual')?.payments ?? 0)} payments, incl. VAT` },
            { icon: Wallet, label: 'Grand total incl. VAT', value: formatMoney(s.grandTotal.incl), note: `VAT ${formatMoney(s.grandTotal.vat ?? 0)} · excl. ${formatMoney(s.grandTotal.excl ?? 0)}` },
          ]} />
          <Card>
            <CardHeader>
              <CardTitle>Sales by tender type</CardTitle>
              <p className="text-sm text-slate-500">VAT is the amount ÷ 11. Brown Point has no VAT. Top-ups are not sales and are left out.</p>
            </CardHeader>
            <CardContent className="px-0 pb-2">
              <VatTable first="Tender type" rows={rows} />
            </CardContent>
          </Card>
          {s.topups.payments > 0 && (
            <p className="flex items-center gap-2 text-sm text-slate-500"><Receipt size={15} /> Top-ups left out: {formatInt(s.topups.payments)} payments, {formatMoney(s.topups.amount)}. They are on the Sales types page.</p>
          )}
        </div>
      )}
    </div>
  );
}
