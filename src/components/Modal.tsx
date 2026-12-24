// A pop-up window over the page: closes with its × button, Cancel, or the Escape key.
import { X, type LucideIcon } from 'lucide-react';
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { cn } from '@/lib/utils';

export function Modal({
  title,
  description,
  icon: Icon,
  onClose,
  children,
  className,
}: {
  title: string;
  description?: string;
  icon?: LucideIcon;
  onClose: () => void;
  children: ReactNode;
  className?: string;
}) {
  const id = useId();
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    // Start in the first field (on computers; on a phone the keyboard would cover the window).
    if (window.matchMedia('(pointer: fine)').matches) {
      panel.current?.querySelector<HTMLElement>('form input:not([disabled]), form select:not([disabled]), form textarea')?.focus();
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) onClose();
    };
    document.addEventListener('keydown', onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
      before?.focus?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return createPortal(
    <div className="fade-in fixed inset-0 z-[60] flex items-start justify-center overflow-y-auto bg-slate-950/55 p-4 backdrop-blur-sm sm:items-center">
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={id}
        className={cn('pop-in relative my-auto w-full max-w-2xl overflow-hidden rounded-2xl bg-card shadow-2xl shadow-slate-950/40 ring-1 ring-black/5 dark:ring-white/10', className)}
      >
        {/* Header: navy like the sidebar, with a soft gold glow and a gold line at the bottom. */}
        <div className="relative overflow-hidden bg-gradient-to-br from-[#14245a] to-[#0a1230] px-6 py-5 text-white">
          <div className="pointer-events-none absolute -right-10 -top-16 h-44 w-44 rounded-full bg-amber-400/20 blur-3xl" aria-hidden />
          <div className="pointer-events-none absolute -bottom-20 left-10 h-40 w-40 rounded-full bg-blue-500/25 blur-3xl" aria-hidden />
          <div className="relative flex items-center gap-4">
            {Icon && (
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-amber-300 to-amber-500 text-[#14245a] shadow-lg shadow-amber-500/30">
                <Icon size={22} strokeWidth={2.2} />
              </span>
            )}
            <div className="min-w-0 flex-1">
              <h2 id={id} className="truncate text-lg font-semibold">{title}</h2>
              {description && <p className="mt-0.5 text-sm text-blue-100/80">{description}</p>}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-blue-100/80 transition hover:rotate-90 hover:bg-white/15 hover:text-white"
            >
              <X size={18} />
            </button>
          </div>
          <div className="absolute inset-x-0 bottom-0 h-0.5 bg-gradient-to-r from-transparent via-amber-400 to-transparent" aria-hidden />
        </div>
        <div className="p-6">{children}</div>
      </div>
    </div>,
    document.body,
  );
}
