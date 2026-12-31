import { CalendarDays, LogOut, Menu, Package, PanelLeftClose, PanelLeftOpen, ReceiptText, Store, Tags, Users, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import type { SessionUser } from '../../shared/types';
import { ThemeToggle } from './ThemeToggle';
import { useLogout } from '@/lib/auth';
import { cn } from '@/lib/utils';

const Brand = ({ size }: { size: 'lg' | 'sm' }) => (
  <span className="flex items-center gap-3 font-semibold text-white">
    <img src="/logo.svg" alt="" className={size === 'lg' ? 'h-11 w-11 rounded-xl shadow-lg shadow-black/25' : 'h-10 w-10 rounded-lg'} />
    <span className={cn('leading-tight', 'text-base')}>Sales<br />Reports</span>
  </span>
);

/** Left sidebar like the POS admin pages. On phones it opens from the menu button. */
export function Layout({ user }: { user: SessionUser }) {
  const logout = useLogout();
  const [open, setOpen] = useState(false);
  // Computers: the sidebar can be hidden to give the reports the whole width. Remembered in this browser.
  const [hidden, setHidden] = useState(() => localStorage.getItem('sidebar') === 'hidden');
  const toggleHidden = (h: boolean) => {
    setHidden(h);
    localStorage.setItem('sidebar', h ? 'hidden' : 'shown');
  };
  const { pathname } = useLocation();
  // Keyboard: "[" (when not typing in a box), or Ctrl+\ (⌘\ on a Mac), hides or shows the sidebar on computers.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!window.matchMedia('(min-width: 1024px)').matches || e.altKey || e.repeat) return;
      const t = e.target as HTMLElement | null;
      const typing = !!t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
      const bracket = e.key === '[' && !e.ctrlKey && !e.metaKey && !typing;
      const backslash = e.key === '\\' && (e.ctrlKey || e.metaKey);
      if (!bracket && !backslash) return;
      e.preventDefault();
      setHidden((h) => {
        localStorage.setItem('sidebar', h ? 'shown' : 'hidden');
        return !h;
      });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // New page (or just logged in): close the phone menu and start at the top.
  useEffect(() => {
    setOpen(false);
    window.scrollTo(0, 0);
  }, [pathname]);

  const link = ({ isActive }: { isActive: boolean }) =>
    cn(
      // Runs to the sidebar's right edge (-mr-3 undoes the sidebar padding) so the active bar sits on the edge.
      'relative -mr-3 flex items-center gap-3 whitespace-nowrap rounded-l-lg py-2.5 pl-3 pr-7 text-sm transition-all duration-200 [&>svg]:transition-transform',
      isActive
        // Active: a rounded white outline, light that fades in towards the edge, a gold bar on the edge, gold icon.
        ? 'rounded-lg ring-2 ring-inset ring-white/85 shadow-[0_0_14px_rgba(255,255,255,.15)] bg-gradient-to-r from-white/0 via-white/[.07] to-white/[.24] font-semibold text-white [&>svg]:text-[#F3C24A] after:absolute after:inset-y-1 after:right-0 after:w-1 after:rounded-l-full after:bg-[#E2A700] after:shadow-[0_0_12px_rgba(226,167,0,.7)]'
        : 'font-medium text-white/70 hover:bg-gradient-to-r hover:from-white/0 hover:to-white/[.06] hover:text-white hover:[&>svg]:translate-x-0.5',
    );

  return (
    <div className={cn('min-h-screen transition-[padding] duration-200', hidden ? 'lg:pl-16' : 'lg:pl-60')}>
      {/* Phone top bar */}
      <header className="sticky top-0 z-30 flex items-center justify-between bg-[#14245a] px-4 py-2.5 lg:hidden dark:bg-[#0e1a42]">
        <Brand size="sm" />
        <button className="grid h-10 w-10 place-items-center rounded-lg text-white hover:bg-white/10" onClick={() => setOpen(true)} aria-label="Open menu">
          <Menu size={22} />
        </button>
      </header>

      {open && <div className="fixed inset-0 z-40 bg-black/40 lg:hidden" onClick={() => setOpen(false)} />}

      {/* Computers, sidebar hidden: a small button at the top left brings it back. */}
      {hidden && (
        <button
          className="fixed left-3 top-4 z-40 hidden h-10 w-10 place-items-center rounded-xl bg-[#14245a] text-white shadow-lg shadow-black/20 hover:bg-[#1d3275] lg:grid dark:bg-[#0e1a42] dark:hover:bg-[#162658]"
          onClick={() => toggleHidden(false)}
          title="Show sidebar ( [ or Ctrl+\ )"
          aria-label="Show sidebar" aria-keyshortcuts="[ Control+\ Meta+\"
        >
          <PanelLeftOpen size={19} />
        </button>
      )}

      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-50 no-scrollbar flex w-60 flex-col overflow-y-auto bg-gradient-to-b from-[#14245a] to-[#0a1230] px-3 py-5 dark:from-[#0e1a42] dark:to-[#060b1c] dark:shadow-[1px_0_0_rgba(255,255,255,.06)] transition-transform duration-200',
          open ? 'translate-x-0' : '-translate-x-full',
          hidden ? 'lg:-translate-x-full' : 'lg:translate-x-0',
        )}
      >
        <div className="flex items-start justify-between px-1">
          <Brand size="lg" />
          <button className="grid h-9 w-9 place-items-center rounded-lg text-white/80 hover:bg-white/10 lg:hidden" onClick={() => setOpen(false)} aria-label="Close menu">
            <X size={20} />
          </button>
          <button className="-mr-1 hidden h-8 w-8 shrink-0 place-items-center rounded-lg text-white/60 hover:bg-white/10 hover:text-white lg:grid" onClick={() => toggleHidden(true)} title="Hide sidebar ( [ or Ctrl+\ )" aria-label="Hide sidebar" aria-keyshortcuts="[ Control+\ Meta+\">
            <PanelLeftClose size={18} />
          </button>
        </div>

        <nav className="mt-8 flex flex-1 flex-col gap-1">
          <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-white/45">Reports</p>
          <NavLink to="/" end className={link}><CalendarDays size={18} /> Daily Sale Summary</NavLink>
          <NavLink to="/sales-types" className={link}><Tags size={18} /> Sales Types</NavLink>
          <NavLink to="/transactions" className={link}><ReceiptText size={18} /> Transactions</NavLink>
          <NavLink to="/items" className={link}><Package size={18} /> Items</NavLink>
          {user.role === 'admin' && (
            <>
              <p className="px-3 pb-1 pt-5 text-[11px] font-semibold uppercase tracking-wider text-white/45">Administration</p>
              <NavLink to="/admin/users" className={link}><Users size={18} /> Users</NavLink>
              <NavLink to="/admin/stores" className={link}><Store size={18} /> Stores</NavLink>
            </>
          )}
          <p className="px-3 pb-1 pt-5 text-[11px] font-semibold uppercase tracking-wider text-white/45">Display</p>
          <ThemeToggle variant="row" className="text-white/70 hover:bg-gradient-to-r hover:from-white/0 hover:to-white/[.06] hover:text-white" />
        </nav>


        <div className="flex items-center gap-2 rounded-xl bg-white/10 p-2">
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#E2A700] text-sm font-bold text-[#172a66]">
            {user.name.trim().charAt(0).toUpperCase() || '?'}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium text-white" title={user.name}>{user.name}</span>
            <span className="block text-xs text-white/60">{user.role === 'admin' ? 'Admin' : 'Franchisee'}</span>
          </span>
          <button className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-white/80 hover:bg-white/15 hover:text-white" onClick={logout} title="Log out" aria-label="Log out">
            <LogOut size={16} />
          </button>
        </div>
      </aside>

      <main className="mx-auto max-w-6xl px-4 py-6 lg:px-8">
        <Outlet />
      </main>
    </div>
  );
}
