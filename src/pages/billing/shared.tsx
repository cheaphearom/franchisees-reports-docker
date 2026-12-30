// What the four billing pages share: the filters (kept while moving between the pages), the filter bar,
// the page header, the debounced search and the pager.
import { ChevronLeft, ChevronRight, MapPin, Search, X } from 'lucide-react';
import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { DateInput, FilterBar, StoreSelect, useStores } from '@/components/Filters';
import { useSession } from '@/lib/auth';
import { Button, Input, Label, LoadingBadge } from '@/components/ui';
import { addDays, todayStr } from '@/lib/utils';

export const BILLING_MAX_DAYS = 35;

/** day: one day; week: Monday to Sunday; month: the 1st to the last day; range: any From – To (up to BILLING_MAX_DAYS). */
export type RangeMode = 'day' | 'week' | 'month' | 'range';

/** store: one store code, or '' for all the stores the user may see. The API takes from and to. */
export interface BillingFilters { mode: RangeMode; from: string; to: string; store: string }

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** The Monday of the week that holds this day. */
export function mondayOf(day: string) {
  const dow = new Date(`${day}T00:00:00Z`).getUTCDay(); // 0 = Sunday
  return addDays(day, dow === 0 ? -6 : 1 - dow);
}

/** The first and last day of the range of this kind that holds this day. */
export function rangeOf(mode: RangeMode, day: string): { from: string; to: string } {
  if (mode === 'week') {
    const from = mondayOf(day);
    return { from, to: addDays(from, 6) };
  }
  if (mode === 'month') {
    const from = `${day.slice(0, 7)}-01`;
    const next = new Date(`${from}T00:00:00Z`);
    next.setUTCMonth(next.getUTCMonth() + 1);
    return { from, to: addDays(next.toISOString().slice(0, 10), -1) };
  }
  return { from: day, to: day };
}

/** "1 – 7 Dec 2026", "Dec 2026" or "10 Dec 2026". */
export function rangeText(mode: RangeMode, from: string, to: string) {
  const d = (x: string) => `${Number(x.slice(8, 10))} ${MONTHS[Number(x.slice(5, 7)) - 1]} ${x.slice(0, 4)}`;
  if (mode === 'month') return `${MONTHS[Number(from.slice(5, 7)) - 1]} ${from.slice(0, 4)}`;
  if (from === to) return d(from);
  return from.slice(0, 7) === to.slice(0, 7) ? `${Number(from.slice(8, 10))} – ${d(to)}` : `${d(from)} – ${d(to)}`;
}

let filters: BillingFilters = (() => {
  try {
    const saved = JSON.parse(sessionStorage.getItem('billing-filters') ?? 'null') as Partial<BillingFilters> | null;
    if (saved?.to) {
      if (saved.mode === 'range' && saved.from) return { mode: 'range', from: saved.from, to: saved.to, store: saved.store ?? '' };
      const mode: RangeMode = saved.mode === 'week' || saved.mode === 'month' ? saved.mode : 'day';
      return { mode, ...rangeOf(mode, mode === 'day' ? saved.to : (saved.from ?? saved.to)), store: saved.store ?? '' };
    }
  } catch { /* ignore */ }
  return { mode: 'day', from: todayStr(), to: todayStr(), store: '' };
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

/** The last 24 months, newest first, as "YYYY-MM". */
function recentMonths(today: string) {
  const out: string[] = [];
  let y = Number(today.slice(0, 4));
  let m = Number(today.slice(5, 7));
  for (let k = 0; k < 24; k++) {
    out.push(`${y}-${String(m).padStart(2, '0')}`);
    if (--m === 0) { m = 12; y--; }
  }
  return out;
}

export function BillingFilterBar({ loading, children }: { loading: boolean; children?: ReactNode }) {
  const [f, set] = useBillingFilters();
  const isAdmin = useSession().data?.role === 'admin';
  const today = todayStr();
  const pick = (mode: RangeMode, day: string) => set({ mode, ...rangeOf(mode, day) });
  // From – To: keep From on or before To; the pages say so when the range is longer than BILLING_MAX_DAYS.
  const setFrom = (from: string) => set({ mode: 'range', from, to: f.to < from ? from : f.to });
  const setTo = (to: string) => set({ mode: 'range', to, from: f.from > to ? to : f.from });
  const lastWeek = addDays(mondayOf(today), -7);
  const lastMonth = addDays(`${today.slice(0, 7)}-01`, -1);
  const presets: { label: string; mode: RangeMode; day: string }[] = [
    { label: 'Today', mode: 'day', day: today },
    { label: 'Yesterday', mode: 'day', day: addDays(today, -1) },
    { label: 'This week', mode: 'week', day: today },
    { label: 'Last week', mode: 'week', day: lastWeek },
    { label: 'This month', mode: 'month', day: today },
    { label: 'Last month', mode: 'month', day: lastMonth },
  ];
  const modes: { mode: RangeMode; label: string }[] = [
    { mode: 'day', label: 'Day' },
    { mode: 'week', label: 'Week' },
    { mode: 'month', label: 'Month' },
    { mode: 'range', label: 'From – To' },
  ];
  const choose = (mode: RangeMode) => {
    if (mode === f.mode) return;
    // From – To starts from what is shown now (a week stays that week); the others start from its last day.
    if (mode === 'range') set({ mode, from: f.from, to: f.to > today ? today : f.to });
    else pick(mode, f.to > today ? today : f.to);
  };
  return (
    <>
    <FilterBar>
      <div className="space-y-1.5">
        <span className="block text-sm font-medium">Range</span>
        <div role="radiogroup" aria-label="Range" className="flex h-9 rounded-md border border-slate-300 p-0.5 dark:border-white/15">
          {modes.map((m) => (
            <button
              key={m.mode}
              type="button"
              role="radio"
              aria-checked={f.mode === m.mode}
              onClick={() => choose(m.mode)}
              className={'rounded px-3 text-sm font-medium transition-colors ' + (f.mode === m.mode ? 'bg-ink text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/10')}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>
      {f.mode === 'day' && <DateInput label="Day" value={f.from} onChange={(day) => pick('day', day)} max={today} />}
      {f.mode === 'week' && (
        <DateInput label="Week of (Mon – Sun)" value={f.from} onChange={(day) => pick('week', day)} max={today} />
      )}
      {f.mode === 'range' && (
        <>
          <DateInput label="From" value={f.from} onChange={setFrom} max={today} />
          <DateInput label="To" value={f.to} onChange={setTo} max={today} />
        </>
      )}
      {f.mode === 'month' && (
        <div className="space-y-1.5">
          <label htmlFor="billing-month" className="block text-sm font-medium">Month</label>
          <select
            id="billing-month"
            value={f.from.slice(0, 7)}
            onChange={(e) => pick('month', `${e.target.value}-01`)}
            className="h-9 rounded-md border border-slate-300 bg-white px-3 text-sm dark:border-white/15 dark:bg-transparent"
          >
            {recentMonths(today).map((m) => <option key={m} value={m}>{MONTHS[Number(m.slice(5, 7)) - 1]} {m.slice(0, 4)}</option>)}
          </select>
        </div>
      )}
      <StoreSelect value={f.store} onChange={(store) => set({ store })} allLabel={isAdmin ? 'All stores' : 'All my stores'} />
      <div className="flex flex-wrap gap-1">
        {presets.map((p) => {
          const r = rangeOf(p.mode, p.day);
          const on = p.mode === f.mode && r.from === f.from && r.to === f.to;
          return (
            <Button key={p.label} variant="ghost" className={'h-9 px-2.5 text-ink ' + (on ? 'bg-ink/10' : '')} onClick={() => pick(p.mode, p.day)} title={rangeText(p.mode, r.from, r.to)}>
              {p.label}
            </Button>
          );
        })}
      </div>
      {children}
      <LoadingBadge show={loading} label="Loading from the office database…" />
    </FilterBar>
    {f.mode !== 'day' && (
      <p className="-mt-2 mb-3 text-sm text-slate-500">
        Showing <b className="font-semibold text-ink dark:text-slate-200">{rangeText(f.mode, f.from, f.to)}</b>
        {f.to > today ? ' (so far)' : ''}
        {f.mode === 'range' && ` · ${daysIn(f.from, f.to)} ${daysIn(f.from, f.to) === 1 ? 'day' : 'days'}, up to ${BILLING_MAX_DAYS}`}
      </p>
    )}
    <NoStoresNote />
    </>
  );
}

export function PageHeader({ title, note, children }: { title: string; note?: string; children?: ReactNode }) {
  const [f] = useBillingFilters();
  const store = useStoreLabel(f.store);
  const location = useStores().data?.find((s) => s.code === f.store)?.location;
  const isAdmin = useSession().data?.role === 'admin';
  return (
    <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-gold-ink">Sales reports · {store ?? (isAdmin ? 'all stores' : 'all my stores')}</p>
        {f.store && location && <p className="mt-0.5 flex items-center gap-1 text-xs text-slate-500"><MapPin size={12} aria-hidden />{location}</p>}
        <h1 className="text-xl font-semibold">{title}</h1>
        {note && <p className="text-sm text-slate-500">{note}</p>}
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

/** How many days From – To covers, both included. */
export function daysIn(from: string, to: string) {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000) + 1;
}

/** The range check the server makes, so the page can say it before asking. */
export function rangeProblem(from: string, to: string) {
  if (from > to) return '"From" must not be after "To".';
  const days = daysIn(from, to);
  if (days > BILLING_MAX_DAYS) return `Pick at most ${BILLING_MAX_DAYS} days (this range has ${days}).`;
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
