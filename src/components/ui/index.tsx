// Small components in the style of shadcn/ui (Tailwind classes, no extra runtime).
import type { ButtonHTMLAttributes, HTMLAttributes, InputHTMLAttributes, LabelHTMLAttributes, SelectHTMLAttributes, TdHTMLAttributes, ThHTMLAttributes } from 'react';
import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';

type Variant = 'default' | 'outline' | 'ghost' | 'destructive';
const variants: Record<Variant, string> = {
  default: 'bg-brand text-brand-foreground hover:bg-brand/90 dark:bg-blue-600 dark:hover:bg-blue-500',
  outline: 'border border-slate-300 bg-card hover:bg-slate-100',
  ghost: 'hover:bg-slate-100',
  destructive: 'bg-red-600 text-white hover:bg-red-700',
};

export function Button({ className, variant = 'default', ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return (
    <button
      className={cn('inline-flex h-9 items-center justify-center gap-2 rounded-md px-4 text-sm font-medium transition-colors disabled:pointer-events-none disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink', variants[variant], className)}
      {...p}
    />
  );
}

export const Card = ({ className, ...p }: HTMLAttributes<HTMLDivElement>) => (
  <div className={cn('rounded-xl border border-slate-200 bg-card shadow-sm', className)} {...p} />
);
export const CardHeader = ({ className, ...p }: HTMLAttributes<HTMLDivElement>) => <div className={cn('p-5 pb-3', className)} {...p} />;
export const CardTitle = ({ className, ...p }: HTMLAttributes<HTMLHeadingElement>) => <h3 className={cn('text-base font-semibold', className)} {...p} />;
export const CardContent = ({ className, ...p }: HTMLAttributes<HTMLDivElement>) => <div className={cn('p-5 pt-0', className)} {...p} />;

const field = 'h-9 w-full rounded-md border border-slate-300 bg-card px-3 text-sm focus-visible:outline-2 focus-visible:outline-ink disabled:opacity-50';
export const Input = ({ className, ...p }: InputHTMLAttributes<HTMLInputElement>) => <input className={cn(field, className)} {...p} />;
export const Select = ({ className, ...p }: SelectHTMLAttributes<HTMLSelectElement>) => <select className={cn(field, 'pr-8', className)} {...p} />;
export const Label = ({ className, ...p }: LabelHTMLAttributes<HTMLLabelElement>) => <label className={cn('text-sm font-medium text-slate-700', className)} {...p} />;

export const Table = ({ className, ...p }: HTMLAttributes<HTMLTableElement>) => (
  <div className="w-full overflow-x-auto"><table className={cn('w-full text-sm', className)} {...p} /></div>
);
export const Th = ({ className, ...p }: ThHTMLAttributes<HTMLTableCellElement>) => (
  <th className={cn('h-9 border-b border-slate-200 bg-page px-3 text-left text-xs font-bold tracking-wide text-slate-600', className)} {...p} />
);
export const Td = ({ className, ...p }: TdHTMLAttributes<HTMLTableCellElement>) => <td className={cn('border-b border-slate-100 px-3 py-2.5', className)} {...p} />;

export const Badge = ({ className, ...p }: HTMLAttributes<HTMLSpanElement>) => (
  <span className={cn('inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700', className)} {...p} />
);

export function ErrorNote({ error }: { error: unknown }) {
  if (!error) return null;
  return <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950/50 dark:text-red-300">{error instanceof Error ? error.message : String(error)}</p>;
}

/** Turning circle shown while data is loading. */
export const Spinner = ({ size = 16, className }: { size?: number; className?: string }) => (
  <Loader2 size={size} className={cn('animate-spin text-ink', className)} aria-hidden />
);

/** Grey pulsing block that stands in for content until the data arrives. */
export const Skeleton = ({ className, ...p }: HTMLAttributes<HTMLDivElement>) => <div className={cn('animate-pulse rounded-md bg-slate-200', className)} {...p} />;

/** "Loading sales…" with a spinner, for the filter bar while new figures load. */
export const LoadingBadge = ({ show, label = 'Loading sales…' }: { show: boolean; label?: string }) =>
  show ? (
    <span role="status" className="ml-auto inline-flex items-center gap-2 self-center rounded-full bg-ink/10 px-3 py-1 text-xs font-medium text-ink">
      <Spinner size={14} /> {label}
    </span>
  ) : null;
