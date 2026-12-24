import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Search, Store as StoreIcon, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import type { Store } from '../../shared/types';
import { Button, Card, CardContent, ErrorNote, Input, Label, Skeleton, Table, Td, Th } from '@/components/ui';
import { api } from '@/lib/api';
import { Modal } from '@/components/Modal';

type Editing = { mode: 'new' } | { mode: 'edit'; store: Store } | null;

/** Admin: the stores (kept in the app's database). The code must be the store number in SQL Server, e.g. F001. */
export function AdminStoresPage() {
  const stores = useQuery({ queryKey: ['admin', 'stores'], queryFn: api.admin.stores });
  const users = useQuery({ queryKey: ['admin', 'users'], queryFn: api.admin.users });
  const [editing, setEditing] = useState<Editing>(null);
  const [search, setSearch] = useState('');
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  const all = stores.data ?? [];
  const shown = all.filter((s) => words.every((w) => `${s.code} ${s.name} ${s.location ?? ''} ${s.isActive ? 'active' : 'turned off'}`.toLowerCase().includes(w)));
  const franchiseesOf = (code: string) => (users.data ?? []).filter((u) => u.role === 'franchisee' && u.isActive && u.storeCodes.includes(code));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">Stores</h1>
          <p className="text-sm text-slate-500">The code is the store number in SQL Server (Store_No), e.g. F001. Give franchisees their stores on the Users page.</p>
        </div>
        <Button onClick={() => setEditing({ mode: 'new' })}>Add store</Button>
      </div>
      <ErrorNote error={stores.error} />
      {editing && <StoreForm key={editing.mode === 'edit' ? editing.store.code : 'new'} editing={editing} onDone={() => setEditing(null)} />}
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
                placeholder="Search code, name or location…"
                aria-label="Search stores"
                className="pl-9 pr-9 [&::-webkit-search-cancel-button]:hidden"
              />
              {search && (
                <button type="button" onClick={() => setSearch('')} aria-label="Clear search" className="absolute right-2 top-1/2 grid h-6 w-6 -translate-y-1/2 place-items-center rounded text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-white/10">
                  <X size={14} />
                </button>
              )}
            </div>
            {stores.data && <p className="text-sm text-slate-500" aria-live="polite">{words.length ? `${shown.length} of ${all.length} stores` : `${all.length} stores`}</p>}
          </div>
          <Table>
            <thead>
              <tr><Th>Code</Th><Th>Name</Th><Th>Location</Th><Th>Franchisees</Th><Th>Status</Th><Th /></tr>
            </thead>
            <tbody>
              {stores.isLoading && [0, 1, 2].map((i) => (
                <tr key={i}>{[0, 1, 2, 3, 4, 5].map((j) => <Td key={j}><Skeleton className="h-5 w-full" /></Td>)}</tr>
              ))}
              {stores.data && all.length === 0 && (
                <tr><Td colSpan={6} className="py-8 text-center text-slate-500">No stores yet. Click <b>Add store</b> to add the first one.</Td></tr>
              )}
              {stores.data && all.length > 0 && shown.length === 0 && (
                <tr><Td colSpan={6} className="py-8 text-center text-slate-500">No stores match “{search.trim()}”.</Td></tr>
              )}
              {shown.map((s) => {
                const who = franchiseesOf(s.code);
                return (
                  <tr key={s.code} className={s.isActive ? '' : 'text-slate-400'}>
                    <Td className="font-medium">{s.code}</Td>
                    <Td>{s.name}</Td>
                    <Td className="text-slate-500">{s.location ?? '–'}</Td>
                    <Td className="max-w-xs">{who.map((u) => u.name).join(', ') || <span className="text-slate-400">None</span>}</Td>
                    <Td>{s.isActive ? 'Active' : 'Turned off'}</Td>
                    <Td className="text-right"><Button variant="outline" className="h-8" onClick={() => setEditing({ mode: 'edit', store: s })}>Edit</Button></Td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}

function StoreForm({ editing, onDone }: { editing: NonNullable<Editing>; onDone: () => void }) {
  const qc = useQueryClient();
  const existing = editing.mode === 'edit' ? editing.store : null;
  const [code, setCode] = useState(existing?.code ?? '');
  const [name, setName] = useState(existing?.name ?? '');
  const [location, setLocation] = useState(existing?.location ?? '');
  const [isActive, setIsActive] = useState(existing?.isActive ?? true);

  const save = useMutation({
    mutationFn: () => (existing ? api.admin.updateStore(existing.code, { name, location, isActive }) : api.admin.createStore({ code: code.trim(), name, location })),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin'] });
      qc.invalidateQueries({ queryKey: ['stores'] });
      onDone();
    },
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    save.mutate();
  };

  return (
    <Modal
      title={existing ? `Edit ${existing.code}` : 'New store'}
      description={existing ? existing.name : 'Add a store to the reports and the franchisee lists.'}
      icon={StoreIcon}
      onClose={onDone}
      className="max-w-xl"
    >
        <form onSubmit={submit} className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="s-code">Code (Store_No)</Label>
              <Input id="s-code" value={code} onChange={(e) => setCode(e.target.value)} required maxLength={64} pattern="[A-Za-z0-9_.\-]+" title="Letters, digits, . - or _" placeholder="F001" disabled={!!existing} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="s-name">Name</Label>
              <Input id="s-name" value={name} onChange={(e) => setName(e.target.value)} required maxLength={150} placeholder="Riverside" />
            </div>
            <div className="space-y-1.5 md:col-span-2">
              <Label htmlFor="s-location">Location</Label>
              <Input id="s-location" value={location} onChange={(e) => setLocation(e.target.value)} maxLength={200} placeholder="Chamkarmon, Phnom Penh" />
            </div>
          </div>
          {existing && (
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} />
              Store is active (turn off to hide it from everyone's reports)
            </label>
          )}
          <ErrorNote error={save.error} />
          <div className="flex justify-end gap-2 border-t border-slate-200 pt-4 dark:border-white/10">
            <Button type="button" variant="outline" onClick={onDone}>Cancel</Button>
            <Button type="submit" disabled={save.isPending}>{save.isPending ? 'Saving…' : existing ? 'Save' : 'Add store'}</Button>
          </div>
        </form>
    </Modal>
  );
}
