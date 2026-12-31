import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronDown, Search, UserPen, UserPlus, X } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { AdminUser, Role, Store } from '../../shared/types';
import { Badge, Button, Card, CardContent, ErrorNote, Input, Label, Select, Table, Td, Th, Skeleton } from '@/components/ui';
import { ExportExcelButton } from '@/components/ExportExcel';
import { api } from '@/lib/api';
import { Modal } from '@/components/Modal';
import { cn, todayStr } from '@/lib/utils';

type Editing = { mode: 'new' } | { mode: 'edit'; user: AdminUser } | null;

export function AdminUsersPage({ currentUserId }: { currentUserId: string }) {
  const users = useQuery({ queryKey: ['admin', 'users'], queryFn: api.admin.users });
  const stores = useQuery({ queryKey: ['admin', 'stores'], queryFn: api.admin.stores });
  const storeFull = new Map((stores.data ?? []).map((s) => [s.code, `${s.code} ${s.name}`]));
  const [editing, setEditing] = useState<Editing>(null);
  // Search by name, email, role, status or store (code or name). Every word must match.
  const [search, setSearch] = useState('');
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  const all = users.data ?? [];
  const shown = words.length === 0 ? all : all.filter((u) => {
    const text = [
      u.name, u.email,
      u.role === 'admin' ? 'admin' : 'franchisee',
      u.isActive ? 'active' : 'turned off',
      ...u.storeCodes.map((c) => storeFull.get(c) ?? c),
    ].join(' ').toLowerCase();
    return words.every((w) => text.includes(w));
  });
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<unknown>(null);
  const exportExcel = async () => {
    if (!users.data || !stores.data) return;
    setExporting(true);
    setExportError(null);
    try {
      const { exportUsers } = await import('@/lib/exportExcel');
      exportUsers({ users: users.data, stores: stores.data }, todayStr());
    } catch (e) {
      setExportError(e);
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold">Users</h1>
        <div className="flex flex-wrap gap-2">
          <ExportExcelButton busy={exporting} disabled={!users.data || !stores.data} onClick={exportExcel} title="Download the users and their stores as an Excel file" />
          <Button onClick={() => setEditing({ mode: 'new' })}>Add user</Button>
        </div>
      </div>
      <ErrorNote error={users.error ?? stores.error ?? exportError} />
      {editing && stores.data && (
        <UserForm
          stores={stores.data}
          key={editing.mode === 'edit' ? editing.user.id : 'new'}
          editing={editing}
          isSelf={editing.mode === 'edit' && editing.user.id === currentUserId}
          onDone={() => setEditing(null)}
        />
      )}
      <Card>
        <CardContent className="space-y-3 pt-5">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative w-full sm:max-w-xs">
              <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden />
              <Input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => e.key === 'Escape' && setSearch('')}
                placeholder="Search name, email or store…"
                aria-label="Search users"
                className="pl-9 pr-9 [&::-webkit-search-cancel-button]:hidden"
              />
              {search && (
                <button type="button" onClick={() => setSearch('')} aria-label="Clear search" className="absolute right-2 top-1/2 grid h-6 w-6 -translate-y-1/2 place-items-center rounded text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-white/10">
                  <X size={14} />
                </button>
              )}
            </div>
            {users.data && (
              <p className="text-sm text-slate-500" aria-live="polite">
                {words.length ? `${shown.length} of ${all.length} users` : `${all.length} users`}
              </p>
            )}
          </div>
          <Table>
            <thead>
              <tr><Th>Name</Th><Th>Email</Th><Th>Role</Th><Th>Stores</Th><Th>Status</Th><Th /></tr>
            </thead>
            <tbody>
              {users.isLoading && [0, 1, 2].map((i) => (
                <tr key={i}>{[0, 1, 2, 3, 4, 5].map((j) => <Td key={j}><Skeleton className="h-5 w-full" /></Td>)}</tr>
              ))}
              {users.data && words.length > 0 && shown.length === 0 && (
                <tr><Td colSpan={6} className="py-8 text-center text-slate-500">No users match “{search.trim()}”.</Td></tr>
              )}
              {shown.map((u) => (
                <tr key={u.id} className={u.isActive ? '' : 'text-slate-400'}>
                  <Td className="font-medium">{u.name}</Td>
                  <Td>{u.email}</Td>
                  <Td><Badge className={u.role === 'admin' ? 'bg-ink/10 text-ink' : ''}>{u.role === 'admin' ? 'Admin' : 'Franchisee'}</Badge></Td>
                  <Td className="max-w-xs">
                    {u.role === 'admin'
                      ? 'All stores'
                      : u.storeCodes.join(', ') || <span className="text-red-600 dark:text-red-400">None</span>}
                  </Td>
                  <Td>{u.isActive ? 'Active' : 'Turned off'}</Td>
                  <Td className="text-right"><Button variant="outline" className="h-8" onClick={() => setEditing({ mode: 'edit', user: u })}>Edit</Button></Td>
                </tr>
              ))}
            </tbody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}

function UserForm({ editing, stores, isSelf, onDone }: { editing: NonNullable<Editing>; stores: Store[]; isSelf: boolean; onDone: () => void }) {
  const qc = useQueryClient();
  const existing = editing.mode === 'edit' ? editing.user : null;
  const [name, setName] = useState(existing?.name ?? '');
  const [email, setEmail] = useState(existing?.email ?? '');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<Role>(existing?.role ?? 'franchisee');
  const [isActive, setIsActive] = useState(existing?.isActive ?? true);
  const [storeCodes, setStoreCodes] = useState<string[]>(existing?.storeCodes ?? []);

  const save = useMutation({
    mutationFn: () =>
      existing
        ? api.admin.updateUser(existing.id, { name, role, isActive, storeCodes, ...(password && { password }) })
        : api.admin.createUser({ email, name, password, role, storeCodes }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'users'] });
      onDone();
    },
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    save.mutate();
  };

  return (
    <Modal
      title={existing ? `Edit ${existing.name}` : 'New user'}
      description={existing ? existing.email : 'Create a login for head office or a franchisee.'}
      icon={existing ? UserPen : UserPlus}
      onClose={onDone}
    >
        <form onSubmit={submit} className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="u-name">Name</Label>
              <Input id="u-name" value={name} onChange={(e) => setName(e.target.value)} required maxLength={150} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="u-email">Email</Label>
              <Input id="u-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required disabled={!!existing} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="u-pass">{existing ? 'New password (leave empty to keep)' : 'Password'}</Label>
              <Input id="u-pass" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} required={!existing} minLength={8} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="u-role">Role</Label>
              <Select id="u-role" value={role} onChange={(e) => setRole(e.target.value as Role)} disabled={isSelf}>
                <option value="franchisee">Franchisee: views the reports of the stores below</option>
                <option value="admin">Admin: all stores, manages users and stores</option>
              </Select>
            </div>
          </div>
          {role === 'franchisee' && <StorePicker stores={stores} value={storeCodes} onChange={setStoreCodes} />}
          {existing && !isSelf && (
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} />
              Account is active (turn off to block logins)
            </label>
          )}
          <ErrorNote error={save.error} />
          <div className="flex justify-end gap-2 border-t border-slate-200 pt-4 dark:border-white/10">
            <Button type="button" variant="outline" onClick={onDone}>Cancel</Button>
            <Button type="submit" disabled={save.isPending}>{save.isPending ? 'Saving…' : existing ? 'Save' : 'Add user'}</Button>
          </div>
        </form>
    </Modal>
  );
}

/**
 * The stores a franchisee can see: a drop-down list where several stores can be ticked.
 * Type to search by code or name; the ticked stores show as chips above the list.
 */
function StorePicker({ stores, value, onChange }: { stores: Store[]; value: string[]; onChange: (codes: string[]) => void }) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const box = useRef<HTMLDivElement>(null);
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = stores.filter((x) => words.every((w) => `${x.code} ${x.name} ${x.location ?? ''}`.toLowerCase().includes(w)));
  const byCode = new Map(stores.map((x) => [x.code, x]));
  const toggle = (code: string) => onChange(value.includes(code) ? value.filter((x) => x !== code) : [...value, code]);

  // Close when clicking outside the picker.
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  if (stores.length === 0) {
    return (
      <div className="space-y-1.5">
        <Label>Stores this franchisee can see</Label>
        <p className="text-sm text-slate-500">No stores yet. Add them on the <a href="/admin/stores" className="font-medium text-ink underline">Stores</a> page first.</p>
      </div>
    );
  }

  return (
    <div className="space-y-1.5" ref={box}>
      <Label htmlFor="u-stores">Stores this franchisee can see</Label>
      <div className="relative">
        <button
          id="u-stores"
          type="button"
          aria-haspopup="listbox"
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
          onKeyDown={(e) => { if (e.key === 'Escape' && open) { e.preventDefault(); setOpen(false); } }}
          className="flex min-h-10 w-full flex-wrap items-center gap-1.5 rounded-md border border-slate-300 bg-card px-2.5 py-1.5 pr-9 text-left text-sm focus:outline-none focus:ring-2 focus:ring-ink/30 dark:border-white/15"
        >
          {value.length === 0 && <span className="px-1 text-slate-400">Select stores…</span>}
          {value.map((code) => (
            <span key={code} className="inline-flex items-center gap-1 rounded-md bg-ink/10 py-0.5 pl-2 pr-1 text-xs font-medium text-ink">
              {code}{byCode.get(code) ? ` · ${byCode.get(code)!.name}` : ''}
              <span
                role="button"
                tabIndex={-1}
                aria-label={`Remove ${code}`}
                onClick={(e) => { e.stopPropagation(); toggle(code); }}
                className="grid h-4 w-4 place-items-center rounded hover:bg-ink/15"
              >
                <X size={12} />
              </span>
            </span>
          ))}
          <ChevronDown size={16} className={cn('pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 transition-transform', open && 'rotate-180')} aria-hidden />
        </button>

        {open && (
          <div className="mt-1 rounded-md border border-slate-200 bg-card shadow-lg dark:border-white/10">
            <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 p-2 dark:border-white/10">
              <div className="relative min-w-48 flex-1">
                <Search size={15} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden />
                <Input
                  autoFocus
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') { e.preventDefault(); if (shown.length === 1) toggle(shown[0].code); }
                    if (e.key === 'Escape') { e.preventDefault(); if (search) setSearch(''); else setOpen(false); }
                  }}
                  placeholder="Search store code, name or location…"
                  aria-label="Search stores"
                  className="h-9 pl-8 [&::-webkit-search-cancel-button]:hidden"
                />
              </div>
              <Button type="button" variant="ghost" className="h-8 px-2 text-ink" onClick={() => onChange([...new Set([...value, ...shown.map((x) => x.code)])])} disabled={shown.length === 0}>
                {words.length ? 'Select shown' : 'Select all'}
              </Button>
              <Button type="button" variant="ghost" className="h-8 px-2 text-ink" onClick={() => { const hide = new Set(shown.map((x) => x.code)); onChange(value.filter((c) => !hide.has(c))); }} disabled={!shown.some((x) => value.includes(x.code))}>
                {words.length ? 'Clear shown' : 'Clear all'}
              </Button>
            </div>
            <ul role="listbox" aria-multiselectable="true" className="no-scrollbar max-h-64 overflow-y-auto py-1 text-sm">
              {shown.length === 0 && <li className="px-3 py-3 text-center text-slate-500">No stores match “{search.trim()}”.</li>}
              {shown.map((x) => (
                <li key={x.code} role="option" aria-selected={value.includes(x.code)}>
                  <label className={cn('flex cursor-pointer items-center gap-2.5 px-3 py-2 hover:bg-slate-100 dark:hover:bg-white/10', !x.isActive && 'text-slate-400')}>
                    <input type="checkbox" checked={value.includes(x.code)} onChange={() => toggle(x.code)} />
                    <span className="min-w-0">
                      <span className="block"><span className="font-medium">{x.code}</span> · {x.name}{!x.isActive && ' (turned off)'}</span>
                      {x.location && <span className="block truncate text-xs text-slate-500">{x.location}</span>}
                    </span>
                  </label>
                </li>
              ))}
            </ul>
            <div className="flex items-center justify-between border-t border-slate-200 px-3 py-2 text-xs text-slate-500 dark:border-white/10">
              <span aria-live="polite">{value.length} of {stores.length} selected{words.length > 0 && ` · ${shown.length} shown`}</span>
              <Button type="button" variant="outline" className="h-7 px-2.5 text-xs" onClick={() => setOpen(false)}>Done</Button>
            </div>
          </div>
        )}
      </div>
      <p className="text-xs text-slate-500">{value.length ? `${value.length} store${value.length === 1 ? '' : 's'} selected.` : 'No store selected: this franchisee will see empty reports.'}</p>
    </div>
  );
}
