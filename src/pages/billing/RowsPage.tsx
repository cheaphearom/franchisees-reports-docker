// Sheets 3 and 4 share this: a long list from the office database, page by page, with a search and Excel export.
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useEffect, useState, type ReactNode } from 'react';
import type { Page } from '../../../shared/billing';
import type { Sheet } from '../../../shared/xlsx';
import { ExportExcelButton, useExcelExport } from '@/components/ExportExcel';
import { Card, CardContent, ErrorNote, Skeleton, Table, Th } from '@/components/ui';
import type { BillingParams } from '@/lib/api';
import { billingFileName, type BillingExportInfo } from '../../../shared/billingWorkbook';
import { BillingFilterBar, PageHeader, Pager, rangeProblem, SearchBox, useBillingFilters, useDebounced, useStoreLabel } from './shared';

const PAGE_SIZE = 100;
/** Excel export reads the rows in pages of this size, up to this many rows. */
const EXPORT_PAGE = 5000;
const EXPORT_MAX = 100_000;

export interface Column<T> { label: string; right?: boolean; cell: (r: T) => ReactNode }

export function RowsPage<T>(p: {
  kind: 'transactions' | 'items';
  title: string;
  note?: string;
  what: string;
  searchPlaceholder: string;
  fetch: (q: BillingParams) => Promise<Page<T>>;
  columns: Column<T>[];
  workbook: (rows: T[], info: BillingExportInfo) => Sheet[];
}) {
  const [f] = useBillingFilters();
  const [search, setSearch] = useState('');
  const term = useDebounced(search.trim());
  const [page, setPage] = useState(1);
  useEffect(() => setPage(1), [f.from, f.to, f.store, term]);
  const storeLabel = useStoreLabel(f.store);
  const problem = rangeProblem(f.from, f.to);
  const base = { from: f.from, to: f.to, store: f.store || undefined, search: term || undefined };
  const q = useQuery({
    queryKey: ['billing', p.kind, f.from, f.to, f.store, term, page],
    queryFn: () => p.fetch({ ...base, page, pageSize: PAGE_SIZE }),
    placeholderData: keepPreviousData,
    enabled: !problem,
  });
  const excel = useExcelExport();
  const [progress, setProgress] = useState('');

  /** Every row of the period (and search), read page by page. */
  const exportExcel = () => excel.run(async () => {
    const rows: T[] = [];
    for (let n = 1; ; n++) {
      setProgress(`${rows.length.toLocaleString('en-US')} rows…`);
      const r = await p.fetch({ ...base, page: n, pageSize: EXPORT_PAGE });
      rows.push(...r.data);
      if (!r.hasMore) break;
      if (rows.length >= EXPORT_MAX) throw new Error(`More than ${EXPORT_MAX.toLocaleString('en-US')} rows: pick fewer days or search for something.`);
    }
    setProgress('');
    const { exportBilling } = await import('@/lib/exportExcel');
    await exportBilling(billingFileName(p.kind, f.from, f.to, f.store), p.workbook(rows, { from: f.from, to: f.to, store: storeLabel, search: term || undefined }));
  }).finally(() => setProgress(''));

  return (
    <div>
      <PageHeader title={p.title} note={p.note}>
        <span className="flex items-center gap-2">
          {progress && <span className="text-xs text-slate-500">{progress}</span>}
          <ExportExcelButton busy={excel.busy} disabled={!q.data?.count} onClick={exportExcel} title="Download every row of this day (and search) as an Excel file" />
        </span>
      </PageHeader>
      <BillingFilterBar loading={q.isFetching}>
        <SearchBox value={search} onChange={setSearch} placeholder={p.searchPlaceholder} />
      </BillingFilterBar>
      <ErrorNote error={problem ?? q.error} />
      <ErrorNote error={excel.error} />
      {!q.data && q.isLoading && <Skeleton className="h-96 rounded-xl" aria-hidden />}
      {q.data && (
        <Card className={q.isFetching ? 'opacity-50 transition-opacity' : ''}>
          <CardContent className="px-0 pb-0 pt-2">
            <Table className="whitespace-nowrap text-[13px]">
              <thead>
                <tr>{p.columns.map((c) => <Th key={c.label} className={'px-2 first:pl-3 last:pr-3 ' + (c.right ? 'text-right' : '')}>{c.label}</Th>)}</tr>
              </thead>
              <tbody>
                {q.data.data.map((r, k) => (
                  <tr key={k} className="hover:bg-ink/[.03]">
                    {p.columns.map((c) => <td key={c.label} className={'border-b border-slate-100 px-2 py-1.5 first:pl-3 last:pr-3 ' + (c.right ? 'text-right tabular-nums' : '')}>{c.cell(r)}</td>)}
                  </tr>
                ))}
                {!q.data.data.length && (
                  <tr><td colSpan={p.columns.length} className="px-3 py-8 text-center text-sm text-slate-500">{term ? `Nothing matches “${term}”.` : `No ${p.what.toLowerCase()} on this day.`}</td></tr>
                )}
              </tbody>
            </Table>
            <Pager page={q.data.page} pageSize={q.data.pageSize} count={q.data.count} hasMore={q.data.hasMore} onPage={setPage} what={p.what} />
          </CardContent>
        </Card>
      )}
    </div>
  );
}
