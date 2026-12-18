import { Moon, Sun } from 'lucide-react';
import { useTheme } from '@/lib/theme';
import { cn } from '@/lib/utils';

/** Switches between light and dark mode. "icon": a round sun / moon button. "row": a labelled menu row. */
export function ThemeToggle({ className, variant = 'icon' }: { className?: string; variant?: 'icon' | 'row' }) {
  const [theme, toggle] = useTheme();
  const dark = theme === 'dark';
  const label = dark ? 'Switch to light mode' : 'Switch to dark mode';
  const Icon = dark ? Sun : Moon;
  if (variant === 'row') {
    return (
      <button type="button" onClick={toggle} aria-label={label} className={cn('flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors', className)}>
        <Icon size={18} /> {dark ? 'Light mode' : 'Dark mode'}
      </button>
    );
  }
  return (
    <button type="button" onClick={toggle} title={label} aria-label={label} className={cn('grid h-8 w-8 place-items-center rounded-lg transition-colors', className)}>
      <Icon size={16} />
    </button>
  );
}
