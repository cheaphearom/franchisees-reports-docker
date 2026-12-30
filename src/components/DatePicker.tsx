// A date button that opens a calendar pop-up.
//   day:   click a day.
//   week:  point at a week to light it up, click to pick it (Monday to Sunday).
//   range: click the first day, then the last; Apply. At most maxDays days.
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { Button, Label } from '@/components/ui';
import { addDays, cn } from '@/lib/utils';

export type PickerMode = 'day' | 'week' | 'range';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];

const dayNo = (d: string) => Number(d.slice(8, 10));
const monthOf = (d: string) => d.slice(0, 7); // YYYY-MM
const nice = (d: string) => `${dayNo(d)} ${SHORT[Number(d.slice(5, 7)) - 1]} ${d.slice(0, 4)}`;
function addMonths(ym: string, n: number) {
  const x = new Date(`${ym}-01T00:00:00Z`);
  x.setUTCMonth(x.getUTCMonth() + n);
  return x.toISOString().slice(0, 7);
}
function mondayOf(d: string) {
  const dow = new Date(`${d}T00:00:00Z`).getUTCDay();
  return addDays(d, dow === 0 ? -6 : 1 - dow);
}
/** How many days a range covers, both ends included, whichever end comes first. */
const daysBetween = (a: string, b: string) => Math.abs(Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000)) + 1;

/** "10 Dec 2026", "1 – 7 Dec 2026" or "28 Nov – 4 Dec 2026". */
export function rangeLabel(from: string, to: string) {
  if (from === to) return nice(from);
  if (from.slice(0, 4) !== to.slice(0, 4)) return `${nice(from)} – ${nice(to)}`;
  if (monthOf(from) === monthOf(to)) return `${dayNo(from)} – ${nice(to)}`;
  return `${dayNo(from)} ${SHORT[Number(from.slice(5, 7)) - 1]} – ${nice(to)}`;
}

/** The 6 × 7 days shown for a month, starting on a Monday; days of other months are null. */
function monthGrid(ym: string): (string | null)[] {
  const first = `${ym}-01`;
  const start = mondayOf(first);
  return Array.from({ length: 42 }, (_, i) => {
    const d = addDays(start, i);
    return monthOf(d) === ym ? d : null;
  });
}

export function DatePicker({
  label,
  mode,
  from,
  to,
  max,
  maxDays = 45,
  onChange,
}: {
  label: string;
  mode: PickerMode;
  from: string;
  to: string;
  max: string;
  maxDays?: number;
  onChange: (from: string, to: string) => void;
}) {
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  const grid = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  // Range being picked: start is set after the first click; end after the second (until Apply).
  const [start, setStart] = useState<string | null>(null);
  const [end, setEnd] = useState<string | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const [focus, setFocus] = useState(to);
  const [shown, setShown] = useState(monthOf(to)); // the right-hand month in range mode, the only one otherwise
  const twoMonths = mode === 'range';

  const openAt = () => {
    setStart(mode === 'range' ? from : null);
    setEnd(mode === 'range' ? to : null);
    setHover(null);
    setFocus(to);
    setShown(monthOf(to));
    setOpen(true);
  };

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  // Keep keyboard focus on the focused day as it moves.
  useEffect(() => {
    if (open) grid.current?.querySelector<HTMLButtonElement>(`[data-day="${focus}"]`)?.focus();
  }, [open, focus, shown]);

  // While picking a range, only days within maxDays of the first click can be the last day.
  const picking = mode === 'range' && start !== null && end === null;
  const blocked = (d: string) => d > max || (picking && daysBetween(start!, d) > maxDays);

  // What is lit up: the range so far (with the pointed day as the end), the pointed week, or the current value.
  let lo = from, hi = to;
  if (mode === 'range' && start) {
    const other = end ?? hover ?? start;
    [lo, hi] = start <= other ? [start, other] : [other, start];
  } else if (mode === 'week' && hover) {
    lo = mondayOf(hover); hi = addDays(lo, 6);
  } else if (mode === 'day' && hover) {
    lo = hi = hover;
  }

  const pick = (d: string) => {
    if (blocked(d)) return;
    if (mode === 'day') { onChange(d, d); setOpen(false); return; }
    if (mode === 'week') { const m = mondayOf(d); onChange(m, addDays(m, 6)); setOpen(false); return; }
    if (!picking) { setStart(d); setEnd(null); return; }
    const [a, b] = start! <= d ? [start!, d] : [d, start!];
    setStart(a); setEnd(b);
  };
  const apply = () => {
    if (start && end && daysBetween(start, end) <= maxDays) onChange(start, end);
    setOpen(false);
  };

  const move = (n: number) => {
    const d = addDays(focus, n);
    setFocus(d);
    const first = twoMonths ? addMonths(shown, -1) : shown;
    if (monthOf(d) < first) setShown(addMonths(shown, -1));
    if (monthOf(d) > shown) setShown(addMonths(shown, 1));
  };
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const keys: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    if (e.key in keys) { e.preventDefault(); move(keys[e.key]); }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(focus); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setOpen(false); }
  };

  const months = twoMonths ? [addMonths(shown, -1), shown] : [shown];
  const nextDisabled = shown >= monthOf(max);
  const count = daysBetween(lo, hi);

  return (
    <div className="relative" ref={box}>
      <div className="space-y-1.5">
      <Label className="block" htmlFor={id}>{label}</Label>
      <button
        id={id}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => (open ? setOpen(false) : openAt())}
        className={cn(
          'flex h-9 min-w-44 items-center gap-2 rounded-md border border-slate-300 bg-card px-3 text-left text-sm transition-colors hover:border-ink/50 focus:outline-none focus:ring-2 focus:ring-ink/30 dark:border-white/15',
          open && 'border-ink ring-2 ring-ink/30',
        )}
      >
        <CalendarDays size={16} className="shrink-0 text-ink" aria-hidden />
        <span className="font-medium">{rangeLabel(from, to)}</span>
      </button>
      </div>

      {open && (
        <div
          role="dialog"
          aria-label={`Pick ${mode === 'range' ? 'a date range' : mode === 'week' ? 'a week' : 'a day'}`}
          className="pop-in absolute left-0 top-full z-40 mt-2 w-max max-w-[calc(100vw-2rem)] rounded-xl border border-slate-200 bg-card p-3 shadow-2xl shadow-slate-950/20 dark:border-white/10"
        >
          <div className="mb-2 flex items-center justify-between">
            <button type="button" onClick={() => setShown(addMonths(shown, -1))} aria-label="Previous month" className="grid h-8 w-8 place-items-center rounded-md text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/10">
              <ChevronLeft size={18} />
            </button>
            <span className="text-xs text-slate-500">
              {mode === 'range' ? (picking ? 'Now click the last day' : 'Click the first day') : mode === 'week' ? 'Click any day of the week' : 'Click a day'}
            </span>
            <button type="button" onClick={() => setShown(addMonths(shown, 1))} disabled={nextDisabled} aria-label="Next month" className="grid h-8 w-8 place-items-center rounded-md text-slate-600 hover:bg-slate-100 disabled:opacity-30 dark:text-slate-300 dark:hover:bg-white/10">
              <ChevronRight size={18} />
            </button>
          </div>

          <div ref={grid} onKeyDown={onKey} onMouseLeave={() => setHover(null)} className="flex flex-wrap gap-5">
            {months.map((ym) => (
              <div key={ym} className={cn(twoMonths && ym !== shown && 'hidden sm:block')}>
                <div className="mb-1.5 text-center text-sm font-semibold">{MONTHS[Number(ym.slice(5, 7)) - 1]} {ym.slice(0, 4)}</div>
                <div className="grid grid-cols-7 text-center text-[11px] font-medium uppercase text-slate-400">
                  {WEEKDAYS.map((w) => <div key={w} className="h-7 leading-7">{w}</div>)}
                </div>
                <div role="grid" className="grid grid-cols-7">
                  {monthGrid(ym).map((d, i) => {
                    if (!d) return <div key={i} className="h-9 w-9" />;
                    const inRange = d >= lo && d <= hi;
                    const isEdge = d === lo || d === hi;
                    const off = blocked(d);
                    const today = d === max;
                    return (
                      <div
                        key={d}
                        className={cn(
                          'relative h-9 w-9',
                          inRange && !(lo === hi) && 'bg-ink/10 dark:bg-blue-400/15',
                          inRange && d === lo && lo !== hi && 'rounded-l-full',
                          inRange && d === hi && lo !== hi && 'rounded-r-full',
                          inRange && i % 7 === 0 && 'rounded-l-full',
                          inRange && i % 7 === 6 && 'rounded-r-full',
                        )}
                      >
                        <button
                          type="button"
                          data-day={d}
                          tabIndex={d === focus ? 0 : -1}
                          disabled={off}
                          aria-pressed={inRange}
                          aria-label={nice(d)}
                          onClick={() => pick(d)}
                          onMouseEnter={() => !off && setHover(d)}
                          onFocus={() => setFocus(d)}
                          className={cn(
                            'relative h-9 w-9 rounded-full text-sm tabular-nums transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-ink/50',
                            off ? 'cursor-not-allowed text-slate-300 dark:text-slate-600' : 'hover:bg-ink/15',
                            isEdge && inRange && 'bg-ink font-semibold text-white shadow-sm hover:bg-ink dark:bg-blue-500',
                            !isEdge && inRange && 'text-ink dark:text-blue-200',
                          )}
                        >
                          {dayNo(d)}
                          {today && <span className={cn('absolute bottom-1 left-1/2 h-1 w-1 -translate-x-1/2 rounded-full', isEdge && inRange ? 'bg-white' : 'bg-amber-500')} aria-hidden />}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          {mode === 'range' && (
            <div className="mt-3 flex items-center justify-between gap-3 border-t border-slate-200 pt-3 dark:border-white/10">
              <span className="text-sm text-slate-600 dark:text-slate-300">
                <b className="font-semibold text-ink dark:text-slate-100">{rangeLabel(lo, hi)}</b>
                <span className={count > maxDays ? 'font-medium text-red-600 dark:text-red-400' : 'text-slate-500'}> · {count} {count === 1 ? 'day' : 'days'} (up to {maxDays})</span>
              </span>
              <span className="flex gap-2">
                <Button type="button" variant="outline" className="h-8 px-3" onClick={() => setOpen(false)}>Cancel</Button>
                <Button type="button" className="h-8 px-3" disabled={!start || !end || count > maxDays} onClick={apply}>Apply</Button>
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
