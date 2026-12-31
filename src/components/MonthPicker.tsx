// A month button that opens a pop-up: the year with ‹ › and its 12 months as a grid (no list to scroll).
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { Label } from '@/components/ui';
import { cn } from '@/lib/utils';

const SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const FULL = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const ym = (y: number, m: number) => `${y}-${String(m).padStart(2, '0')}`;
/** Move a "YYYY-MM" by n months. */
function shift(v: string, n: number) {
  const k = Number(v.slice(0, 4)) * 12 + Number(v.slice(5, 7)) - 1 + n;
  return ym(Math.floor(k / 12), (k % 12) + 1);
}

/**
 * value, max and min are "YYYY-MM"; months after max or before min are greyed out.
 * onChange gets the picked "YYYY-MM".
 */
export function MonthPicker({ label, value, min, max, onChange }: {
  label: string; value: string; min: string; max: string; onChange: (month: string) => void;
}) {
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  const grid = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [year, setYear] = useState(Number(value.slice(0, 4)));
  const [focus, setFocus] = useState(value);

  const openAt = () => { setYear(Number(value.slice(0, 4))); setFocus(value); setOpen(true); };
  const pick = (m: string) => { onChange(m); setOpen(false); };
  const blocked = (m: string) => m > max || m < min;

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);
  useEffect(() => {
    if (open) grid.current?.querySelector<HTMLButtonElement>(`[data-month="${focus}"]`)?.focus();
  }, [open, focus, year]);

  const move = (n: number) => {
    const next = shift(focus, n);
    if (blocked(next)) return;
    setFocus(next);
    setYear(Number(next.slice(0, 4)));
  };
  const onKey = (e: KeyboardEvent) => {
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -3, ArrowDown: 3 }[e.key];
    if (step) { e.preventDefault(); move(step); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setOpen(false); }
  };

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
          <span className="font-medium">{FULL[Number(value.slice(5, 7)) - 1]} {value.slice(0, 4)}</span>
        </button>
      </div>

      {open && (
        <div
          role="dialog"
          aria-label="Pick a month"
          className="pop-in absolute left-0 top-full z-40 mt-2 w-72 rounded-xl border border-slate-200 bg-card p-3 shadow-2xl shadow-slate-950/20 dark:border-white/10"
        >
          <div className="mb-2 flex items-center justify-between">
            <button type="button" onClick={() => setYear(year - 1)} disabled={year <= Number(min.slice(0, 4))} aria-label="Previous year" className="grid h-8 w-8 place-items-center rounded-md text-slate-600 hover:bg-slate-100 disabled:opacity-30 dark:text-slate-300 dark:hover:bg-white/10">
              <ChevronLeft size={18} />
            </button>
            <span className="text-sm font-semibold" aria-live="polite">{year}</span>
            <button type="button" onClick={() => setYear(year + 1)} disabled={year >= Number(max.slice(0, 4))} aria-label="Next year" className="grid h-8 w-8 place-items-center rounded-md text-slate-600 hover:bg-slate-100 disabled:opacity-30 dark:text-slate-300 dark:hover:bg-white/10">
              <ChevronRight size={18} />
            </button>
          </div>
          <div ref={grid} className="grid grid-cols-3 gap-1.5" onKeyDown={onKey}>
            {SHORT.map((name, i) => {
              const m = ym(year, i + 1);
              const on = m === value;
              const off = blocked(m);
              return (
                <button
                  key={m}
                  type="button"
                  data-month={m}
                  tabIndex={m === focus ? 0 : -1}
                  disabled={off}
                  aria-pressed={on}
                  aria-label={`${FULL[i]} ${year}`}
                  onClick={() => pick(m)}
                  className={cn(
                    'relative h-10 rounded-lg text-sm transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-ink/50',
                    on ? 'bg-ink font-semibold text-white shadow' : 'hover:bg-ink/10 dark:hover:bg-white/10',
                    off && 'cursor-not-allowed text-slate-300 hover:bg-transparent dark:text-slate-600',
                  )}
                >
                  {name}
                  {m === max && !on && <span className="absolute bottom-1 left-1/2 h-1 w-1 -translate-x-1/2 rounded-full bg-amber-500" aria-hidden />}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
