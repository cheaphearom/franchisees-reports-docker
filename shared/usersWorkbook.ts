// "Export to Excel" on the Users page: who can log in, and which stores each franchisee sees.
import type { AdminUser, Store } from './types.js';
import type { Cell, Sheet } from './xlsx.js';

export interface UsersExport {
  users: AdminUser[];
  stores: Store[];
  createdAt?: Date;
}

const roleLabel = (u: AdminUser) => (u.role === 'admin' ? 'Admin' : 'Franchisee');
const statusLabel = (active: boolean) => (active ? 'Active' : 'Turned off');
const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const day = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

function header(title: string, line: string, createdAt?: Date): Cell[][] {
  const made = (createdAt ?? new Date()).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });
  return [[{ v: title, s: 'title' }], [{ v: line, s: 'note' }], [{ v: `Exported ${made}.`, s: 'note' }], []];
}

export function usersWorkbook({ users, stores, createdAt }: UsersExport): Sheet[] {
  const active = users.filter((u) => u.isActive).length;
  const franchisees = users.filter((u) => u.role === 'franchisee');
  return [
    {
      name: 'Users',
      cols: [26, 34, 13, 13, 10, 40, 14],
      rows: [
        ...header('Users', `${count(users.length, 'user', 'users')} · ${active} active · ${users.length - active} turned off`, createdAt),
        ['Name', 'Email', 'Role', 'Status', 'Stores', 'Store codes', 'Added'].map((v) => ({ v, s: 'head' as const })),
        ...users.map((u): Cell[] => [
          u.name, u.email, roleLabel(u), statusLabel(u.isActive),
          u.role === 'admin' ? 'All' : u.storeCodes.length,
          u.role === 'admin' ? 'All stores' : u.storeCodes.join(', ') || 'None',
          day(u.createdAt),
        ]),
      ],
    },
    {
      name: 'Store access',
      cols: [12, 30, 13, 16, 50],
      rows: [
        ...header('Store access', `${count(stores.length, 'store', 'stores')} · which franchisees can see each store`, createdAt),
        ['Code', 'Store', 'Status', 'Franchisees', 'Names'].map((v) => ({ v, s: 'head' as const })),
        ...stores.map((s): Cell[] => {
          const who = franchisees.filter((u) => u.storeCodes.includes(s.code));
          const activeWho = who.filter((u) => u.isActive).length;
          return [
            s.code, s.name, statusLabel(s.isActive), activeWho,
            who.map((u) => (u.isActive ? u.name : `${u.name} (turned off)`)).join(', ') || 'None',
          ];
        }),
      ],
    },
  ];
}

export function usersFileName(date: string) {
  return `users-${date}.xlsx`;
}
