import type { LucideIcon } from 'lucide-react';

/** A row of small "good to know" chips above or below the report. */
export function Highlights({ items }: { items: Array<{ icon: LucideIcon; label: string; value: string; note?: string }> }) {
  if (!items.length) return null;
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {items.map(({ icon: Icon, label, value, note }) => (
        <div key={label} className="flex items-center gap-3 rounded-xl border border-slate-200 bg-card p-3.5 shadow-sm">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-[#E2A700]/15 text-gold-ink"><Icon size={18} /></span>
          <span className="min-w-0">
            <span className="block text-xs text-slate-500">{label}</span>
            <span className="block truncate font-semibold">{value}</span>
            {note && <span className="block text-xs text-slate-500">{note}</span>}
          </span>
        </div>
      ))}
    </div>
  );
}
