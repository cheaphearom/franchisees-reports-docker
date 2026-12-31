import { useQuery } from '@tanstack/react-query';
import { Check, ChevronDown, MapPin, Search } from 'lucide-react';
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { Input, Label, Select } from './ui';
import { api } from '@/lib/api';
import { cn } from '@/lib/utils';

/** The stores the logged-in user may see. */
export function useStores() {
  return useQuery({ queryKey: ['stores'], queryFn: api.stores, staleTime: 5 * 60_000 });
}

/** Store picker you can type in: type a code, name or location (e.g. "F001", "toul kork" or "siem reap") and pick from the matches. */
export function StoreSelect({ value, onChange, allLabel }: { value: string; onChange: (v: string) => void; allLabel: string }) {
  const { data: stores = [], isLoading } = useStores();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const listRef = useRef<HTMLUListElement>(null);
  const id = useId();

  const all = `${allLabel} (${stores.length})`;
  const selected = stores.find((s) => s.code === value);
  const label = selected ? `${selected.code} · ${selected.name}` : stores.length === 1 ? `${stores[0].code} · ${stores[0].name}` : all;

  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const matches = stores.filter((s) => words.every((w) => `${s.code} ${s.name} ${s.location ?? ''}`.toLowerCase().includes(w)));
  const options: { code: string; text: string; location?: string | null }[] = [
    ...(words.length === 0 ? [{ code: '', text: all }] : []),
    ...matches.map((s) => ({ code: s.code, text: `${s.code} · ${s.name}`, location: s.location })),
  ];

  useEffect(() => {
    listRef.current?.querySelector(`[data-i="${active}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [active, open]);

  // None or one store: nothing to choose.
  if (stores.length <= 1) {
    return (
      <Field label="Store">
        <Select value="" disabled className="min-w-48">
          <option value="">{isLoading ? 'Loading…' : stores.length === 0 ? 'No stores' : label}</option>
        </Select>
      </Field>
    );
  }

  const start = () => {
    setQuery('');
    setActive(Math.max(0, stores.findIndex((s) => s.code === value) + 1));
    setOpen(true);
  };
  const pick = (v: string) => {
    onChange(v);
    setOpen(false);
  };
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (!open && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { e.preventDefault(); start(); return; }
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((i) => Math.min(i + 1, options.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((i) => Math.max(i - 1, 0)); }
    else if (e.key === 'Enter' && open) { e.preventDefault(); if (options[active]) pick(options[active].code); }
    else if (e.key === 'Escape' && open) { e.preventDefault(); setOpen(false); }
  };

  return (
    <Field label="Store" htmlFor={id}>
      <div className="relative min-w-64">
        <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden />
        <Input
          id={id}
          role="combobox"
          aria-expanded={open}
          aria-controls={`${id}-list`}
          aria-autocomplete="list"
          aria-activedescendant={open && options[active] ? `${id}-${active}` : undefined}
          autoComplete="off"
          spellCheck={false}
          placeholder="Code, name or location…"
          value={open ? query : label}
          onFocus={(e) => { start(); e.currentTarget.select(); }}
          onClick={() => !open && start()}
          onBlur={() => setOpen(false)}
          onChange={(e) => { setQuery(e.target.value); setActive(0); setOpen(true); }}
          onKeyDown={onKeyDown}
          className="pl-8 pr-8"
        />
        <ChevronDown size={15} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden />
        {open && (
          <ul
            ref={listRef}
            id={`${id}-list`}
            role="listbox"
            className="absolute left-0 right-0 top-full z-30 mt-1 no-scrollbar max-h-72 overflow-y-auto rounded-md border border-slate-200 bg-card py-1 text-sm shadow-lg"
          >
            {options.length === 0 && <li className="px-3 py-2 text-slate-500">No stores match “{query.trim()}”.</li>}
            {options.map((o, i) => (
              <li
                key={o.code || 'all'}
                id={`${id}-${i}`}
                data-i={i}
                role="option"
                aria-selected={o.code === value}
                onMouseDown={(e) => { e.preventDefault(); pick(o.code); }}
                onMouseMove={() => setActive(i)}
                className={cn('flex cursor-pointer items-center justify-between gap-3 px-3 py-2', i === active && 'bg-slate-100 dark:bg-white/10', o.code === value && 'font-semibold text-ink')}
              >
                <span className="min-w-0">
                  <span className="block truncate">{o.text}</span>
                  {o.location && <span className="flex items-center gap-1 truncate text-xs font-normal text-slate-500"><MapPin size={11} aria-hidden className="shrink-0" />{o.location}</span>}
                </span>
                {o.code === value && <Check size={14} aria-hidden className="shrink-0" />}
              </li>
            ))}
          </ul>
        )}
      </div>
    </Field>
  );
}

export function DateInput({ label, value, onChange, max }: { label: string; value: string; onChange: (v: string) => void; max?: string }) {
  const id = useId();
  return (
    <Field label={label} htmlFor={id}>
      <Input id={id} type="date" value={value} max={max} onChange={(e) => e.target.value && onChange(e.target.value)} />
    </Field>
  );
}

function Field({ label, htmlFor, children }: { label: string; htmlFor?: string; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label className="block" htmlFor={htmlFor}>{label}</Label>
      {children}
    </div>
  );
}

/** Filters in a card that stays at the top while scrolling on bigger screens (on phones it would cover the figures). */
export const FilterBar = ({ children }: { children: ReactNode }) => (
  <div className="mb-5 flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-card p-3 shadow-sm lg:sticky lg:top-0 lg:z-10">{children}</div>
);
