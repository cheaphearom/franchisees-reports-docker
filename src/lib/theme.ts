import { useSyncExternalStore } from 'react';

export type Theme = 'light' | 'dark';
const KEY = 'theme';
const media = () => window.matchMedia('(prefers-color-scheme: dark)');

/** The saved choice, or the device setting when nothing was picked yet. */
function current(): Theme {
  let saved: string | null = null;
  try { saved = localStorage.getItem(KEY); } catch { /* private mode */ }
  if (saved === 'light' || saved === 'dark') return saved;
  return media().matches ? 'dark' : 'light';
}

const listeners = new Set<() => void>();
function apply() {
  document.documentElement.classList.toggle('dark', current() === 'dark');
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  listeners.add(l);
  const m = media();
  m.addEventListener('change', apply); // follows the device until the person picks a mode
  return () => { listeners.delete(l); m.removeEventListener('change', apply); };
}

export function setTheme(t: Theme) {
  try { localStorage.setItem(KEY, t); } catch { /* private mode: still switch for this visit */ }
  apply();
}

/** Light or dark, kept in step with the <html class="dark"> the page actually shows. */
export function useTheme(): [Theme, () => void] {
  const theme = useSyncExternalStore(subscribe, current, () => 'light' as Theme);
  return [theme, () => setTheme(theme === 'dark' ? 'light' : 'dark')];
}
