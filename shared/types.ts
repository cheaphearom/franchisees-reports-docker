// Types shared by the API (server/) and the web app (src/).

export type Role = 'admin' | 'franchisee';

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  role: Role;
}

export interface AdminUser extends SessionUser {
  isActive: boolean;
  createdAt: string;
  /** Store codes this user can see (franchisees). Admins see every store. */
  storeCodes: string[];
}

/** A store, kept in the app's database. code = the store number in SQL Server (Store_No), e.g. F001. */
export interface Store {
  code: string;
  name: string;
  /** Where the store is, e.g. "Chamkarmon, Phnom Penh"; null when not set */
  location: string | null;
  isActive: boolean;
}
