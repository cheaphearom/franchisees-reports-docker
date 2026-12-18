// What the four billing pages share: the filters (kept while moving between the pages), the filter bar,
// the page header, the debounced search and the pager.
import { ChevronLeft, ChevronRight, Search, X } from 'lucide-react';
import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { DateInput, FilterBar, StoreSelect, useStores } from '@/components/Filters';
import { useSession } from '@/lib/auth';
import { Button, Input, Label, LoadingBadge } from '@/components/ui';
import { addDays, todayStr } from '@/lib/utils';

export const BILLING_MAX_DAYS = 35;

/** store: one store code, or '' for all the stores the user may see. */
export interface BillingFilters { from: string; to: string; store: string }

let filters: BillingFilters = (() => {
  try {
    const saved = JSON.parse(sessionStorage.getItem('billing-filters') ?? 'null') as BillingFilters | null;
    // The pages show one day at a time; an older saved range becomes its last day.
    if (saved?.to) return { from: saved.to, to: saved.to, store: saved.store ?? '' };
  } catch { /* ignore */ }
  return { from: todayStr(), to: todayStr(), store: '' };
})();
const listeners = new Set<() => void>();

/** The billing filters, shared by the four pages and kept for this browser tab. */
export function useBillingFilters(): [BillingFilters, (f: Partial<BillingFilters>) => void] {
  const f = useSyncExternalStore((l) => (listeners.add(l), () => listeners.delete(l)), () => filters);
  const set = (p: Partial<BillingFilters>) => {
    filters = { ...filters, ...p };
    sessionStorage.setItem('billing-filters', JSON.stringify(filters));
    listeners.forEach((l) => l());
  };
  return [f, set];
}

export function BillingFilterBar({ loading, children }: { loading: boolean; children?: ReactNode }) {
  const [f, set] = useBillingFilters();
  const isAdmin = useSession().data?.role === 'admin';
  const today = todayStr();
  const presets = [
    { label: 'Today', from: today, to: today },
    { label: 'Yesterday', from: addDays(today, -1), to: addDays(today, -1) },
  ];
  return (
    <>
    <FilterBar>
      {/* One day: the API still takes from and to, both set to this day. */}
      <DateInput label="Day" value={f.from} onChange={(day) => set({ from: day, to: day })} max={today} />
      <StoreSelect value={f.store} onChange={(store) => set({ store })} allLabel={isAdmin ? 'All stores' : 'All my stores'} />
      <div className="flex flex-wrap gap-1">
        {presets.map((p) => (
          <Button key={p.label} variant="ghost" className={'h-9 px-2.5 text-ink ' + (p.from === f.from && p.to === f.to ? 'bg-ink/10' : '')} onClick={() => set({ from: p.from, to: p.to })} title={p.from}>
            {p.label}
          </Button>
        ))}
      </div>
      {children}
      <LoadingBadge show={loading} label="Loading from the office database…" />
    </FilterBar>
    <NoStoresNote />
    </>
  );
}

export function PageHeader({ title, note, children }: { title: string; note: string; children?: ReactNode }) {
  const [f] = useBillingFilters();
  const store = useStoreLabel(f.store);
  const isAdmin = useSession().data?.role === 'admin';
  return (
    <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-gold-ink">Sales reports · {store ?? (isAdmin ? 'all stores' : 'all my stores')}</p>
        <h1 className="text-xl font-semibold">{title}</h1>
        <p className="text-sm text-slate-500">{note}</p>
      </div>
      {children}
    </div>
  );
}

/** Value that follows the input after the user stops typing, so each key press does not query the database. */
export function useDebounced<T>(value: T, ms = 400) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

export function SearchBox({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <div className="space-y-1.5">
      <Label className="block" htmlFor="billing-search">Search</Label>
      <div className="relative w-64">
        <Search size={15} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden />
        <Input id="billing-search" value={value} maxLength={50} placeholder={placeholder} className="pl-8 pr-8" onChange={(e) => onChange(e.target.value)} onKeyDown={(e) => e.key === 'Escape' && onChange('')} />
        {value && (
          <button type="button" onClick={() => onChange('')} aria-label="Clear search" className="absolute right-2 top-1/2 grid h-6 w-6 -translate-y-1/2 place-items-center rounded text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-white/10">
            <X size={14} />
          </button>
        )}
      </div>
    </div>
  );
}

export function Pager({ page, pageSize, count, hasMore, onPage, what }: { page: number; pageSize: number; count: number; hasMore: boolean; onPage: (p: number) => void; what: string }) {
  const first = count ? (page - 1) * pageSize + 1 : 0;
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 px-3 py-3 text-sm text-slate-500">
      <span>{count ? `${what} ${first.toLocaleString('en-US')}–${(first + count - 1).toLocaleString('en-US')}${hasMore ? '' : ' (end)'}` : `No ${what.toLowerCase()}`}</span>
      <span className="flex items-center gap-2">
        <Button variant="outline" className="h-8 px-2" disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label="Previous page"><ChevronLeft size={16} /> Previous</Button>
        <span className="min-w-14 text-center">Page {page}</span>
        <Button variant="outline" className="h-8 px-2" disabled={!hasMore} onClick={() => onPage(page + 1)} aria-label="Next page">Next <ChevronRight size={16} /></Button>
      </span>
    </div>
  );
}

/** The range check the server makes, so the page can say it before asking. */
export function rangeProblem(from: string, to: string) {
  if (from > to) return '"From" must not be after "To".';
  const days = Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000) + 1;
  if (days > BILLING_MAX_DAYS) return `Pick at most ${BILLING_MAX_DAYS} days.`;
  return null;
}

/** The picked store as "F001 · Riverside" for exports, or undefined for all stores. */
export function useStoreLabel(code: string): string | undefined {
  const { data: stores = [] } = useStores();
  if (!code) return undefined;
  const s = stores.find((x) => x.code === code);
  return s ? `${s.code} · ${s.name}` : code;
}

/** Shown to a franchisee who has no store yet. */
export function NoStoresNote() {
  const { data: stores, isSuccess } = useStores();
  const isAdmin = useSession().data?.role === 'admin';
  if (!isSuccess || (stores?.length ?? 0) > 0) return null;
  return (
    <p className="mb-4 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200">
      {isAdmin ? 'No stores yet. Add them on the Stores page, then give franchisees their stores on the Users page.' : 'No store is assigned to your account yet. Please ask head office to give you access to your stores.'}
    </p>
  );
}
