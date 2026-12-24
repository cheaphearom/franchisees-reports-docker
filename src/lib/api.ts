import type { ItemRow, Page, TenderTotalsReport, TransactionRow } from '../../shared/billing';
import type { AdminUser, Role, SessionUser, Store } from '../../shared/types';

export class ApiError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`/api${path}`, {
    ...init,
    credentials: 'same-origin',
    headers: { ...(init.body ? { 'Content-Type': 'application/json' } : {}), ...init.headers },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, (body as { message?: string }).message ?? `Error ${res.status}`);
  return body as T;
}

export interface BillingParams { from: string; to: string; store?: string; search?: string; page?: number; pageSize?: number }
function billingParams(q: BillingParams) {
  const p = new URLSearchParams({ from: q.from, to: q.to });
  if (q.store) p.set('store', q.store);
  if (q.search) p.set('search', q.search);
  if (q.page) p.set('page', String(q.page));
  if (q.pageSize) p.set('pageSize', String(q.pageSize));
  return p;
}

export const api = {
  me: () => request<{ user: SessionUser }>('/auth/me').then((r) => r.user),
  login: (email: string, password: string) =>
    request<{ user: SessionUser }>('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) }).then((r) => r.user),
  logout: () => request('/auth/logout', { method: 'POST' }),

  /** The stores the logged-in user may see (all active stores for an admin). */
  stores: () => request<{ data: Store[] }>('/billing/stores').then((r) => r.data),

  billing: {
    tenderTotals: (q: BillingParams) => request<TenderTotalsReport>(`/billing/tender-totals?${billingParams(q)}`),
    transactions: (q: BillingParams) => request<Page<TransactionRow>>(`/billing/transactions?${billingParams(q)}`),
    items: (q: BillingParams) => request<Page<ItemRow>>(`/billing/items?${billingParams(q)}`),
  },

  admin: {
    users: () => request<{ data: AdminUser[] }>('/admin/users').then((r) => r.data),
    createUser: (u: { email: string; name: string; password: string; role: Role; storeCodes: string[] }) =>
      request<{ data: AdminUser }>('/admin/users', { method: 'POST', body: JSON.stringify(u) }).then((r) => r.data),
    updateUser: (id: string, u: Partial<{ name: string; password: string; role: Role; isActive: boolean; storeCodes: string[] }>) =>
      request<{ data: AdminUser }>(`/admin/users/${id}`, { method: 'PATCH', body: JSON.stringify(u) }).then((r) => r.data),
    stores: () => request<{ data: Store[] }>('/admin/stores').then((r) => r.data),
    createStore: (s: { code: string; name: string; location?: string }) =>
      request<{ data: Store }>('/admin/stores', { method: 'POST', body: JSON.stringify(s) }).then((r) => r.data),
    updateStore: (code: string, s: Partial<{ name: string; location: string; isActive: boolean }>) =>
      request<{ data: Store }>(`/admin/stores/${encodeURIComponent(code)}`, { method: 'PATCH', body: JSON.stringify(s) }).then((r) => r.data),
  },
};
