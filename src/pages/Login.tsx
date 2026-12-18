import { useQueryClient } from '@tanstack/react-query';
import { CalendarDays, Eye, EyeOff, Lock, Mail, ReceiptText, ShieldCheck } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { ThemeToggle } from '@/components/ThemeToggle';
import { Button, ErrorNote, Input, Label } from '@/components/ui';
import { api } from '@/lib/api';

/** Big logo with a soft gold glow and slowly turning rings behind it. */
function LogoHero({ size }: { size: number }) {
  return (
    <div className="relative grid place-items-center" style={{ width: size * 2, height: size * 2 }}>
      <div className="glow-pulse absolute rounded-full bg-[#E2A700]/35 blur-3xl" style={{ width: size * 1.3, height: size * 1.3 }} />
      <svg className="ring-spin absolute inset-0" viewBox="0 0 200 200" aria-hidden>
        <circle cx="100" cy="100" r="96" fill="none" stroke="#E2A700" strokeOpacity=".35" strokeWidth=".6" strokeDasharray="2 6" />
      </svg>
      <svg className="ring-spin-rev absolute" style={{ inset: size * 0.22 }} viewBox="0 0 200 200" aria-hidden>
        <circle cx="100" cy="100" r="96" fill="none" stroke="#ffffff" strokeOpacity=".18" strokeWidth=".8" strokeDasharray="30 14" />
      </svg>
      <img
        src="/logo.svg"
        alt="Logo"
        className="logo-float relative shadow-2xl shadow-black/40"
        style={{ width: size, height: size, borderRadius: size * 0.19 }}
      />
    </div>
  );
}

const FEATURES = [
  { icon: CalendarDays, text: 'Daily sales by tender type, with VAT' },
  { icon: ReceiptText, text: 'Sales types, receipts and items' },
  { icon: ShieldCheck, text: 'View only, straight from the sales database' },
];

// Focus the email box on computers only: on a phone it would scroll the big logo out of view.
const wide = typeof window !== 'undefined' && window.matchMedia('(min-width: 1024px)').matches;

export function LoginPage() {
  const qc = useQueryClient();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      qc.setQueryData(['me'], await api.login(email, password));
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-[1.1fr_1fr]">
      {/* Brand side: big logo on the POS blue */}
      <section className="relative flex flex-col items-center justify-center overflow-hidden bg-gradient-to-br from-[#172a66] via-brand to-[#2b4fb3] dark:from-[#0c1531] dark:via-[#15275e] dark:to-[#1e3a8a] px-6 py-10 text-white lg:py-16">
        <div className="pointer-events-none absolute -left-32 -top-32 h-96 w-96 rounded-full bg-brand-bright/25 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-40 -right-24 h-[28rem] w-[28rem] rounded-full bg-[#E2A700]/10 blur-3xl" />
        <div className="hidden lg:block"><LogoHero size={176} /></div>
        <div className="lg:hidden"><LogoHero size={112} /></div>
        <div className="rise-in relative mt-2 text-center lg:mt-6">
          <h1 className="text-3xl font-semibold tracking-tight lg:text-4xl">Franchisee Reports</h1>
          <p className="mt-2 text-white/75">Sales of every store, every day.</p>
        </div>
        <ul className="rise-in relative mt-8 hidden space-y-3 lg:block" style={{ animationDelay: '.15s' }}>
          {FEATURES.map(({ icon: Icon, text }) => (
            <li key={text} className="flex items-center gap-3 text-sm text-white/85">
              <span className="grid h-8 w-8 place-items-center rounded-lg bg-white/10 text-[#F3C24A]"><Icon size={16} /></span>
              {text}
            </li>
          ))}
        </ul>
      </section>

      {/* Form side */}
      <section className="relative flex items-center justify-center bg-page px-4 py-10">
        <ThemeToggle className="absolute right-4 top-4 h-9 w-9 text-slate-500 hover:bg-slate-200 hover:text-slate-900" />
        <div className="rise-in w-full max-w-sm" style={{ animationDelay: '.1s' }}>
          <h2 className="text-2xl font-semibold">Welcome back</h2>
          <p className="mt-1 text-sm text-slate-500">Log in to see the sales reports.</p>
          <form onSubmit={submit} className="mt-6 space-y-4 rounded-2xl border border-slate-200 bg-card p-6 shadow-sm">
            <div className="space-y-1.5">
              <Label htmlFor="email">Email</Label>
              <div className="relative">
                <Mail size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <Input id="email" type="email" autoComplete="username" className="h-10 pl-9" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus={wide} />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="password">Password</Label>
              <div className="relative">
                <Lock size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <Input id="password" type={show ? 'text' : 'password'} autoComplete="current-password" className="h-10 px-9" value={password} onChange={(e) => setPassword(e.target.value)} required />
                <button
                  type="button"
                  onClick={() => setShow((s) => !s)}
                  className="absolute right-2 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded text-slate-400 hover:text-slate-700"
                  aria-label={show ? 'Hide password' : 'Show password'}
                >
                  {show ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>
            <ErrorNote error={error} />
            <Button type="submit" className="h-10 w-full" disabled={busy}>{busy ? 'Logging in…' : 'Log in'}</Button>
          </form>
          <p className="mt-6 text-center text-xs text-slate-400">No account or forgot your password? Ask head office.</p>
        </div>
      </section>
    </div>
  );
}
