// Stores and who can see them, kept in the app's database (Postgres).
import { and, asc, eq, inArray } from 'drizzle-orm';
import type { SessionUser, Store } from '../shared/types.js';
import type { DB } from './db/client.js';
import { stores, userStores } from './db/schema.js';

const toStore = (s: typeof stores.$inferSelect): Store => ({ code: s.code, name: s.name, location: s.location, isActive: s.isActive });

/** Every store, active or not, for the admin pages. */
export async function allStores(db: DB): Promise<Store[]> {
  return (await db.select().from(stores).orderBy(asc(stores.code))).map(toStore);
}

/** The active stores a user may see: every active store for an admin, the assigned active ones for a franchisee. */
export async function storesFor(db: DB, user: SessionUser): Promise<Store[]> {
  if (user.role === 'admin') {
    return (await db.select().from(stores).where(eq(stores.isActive, true)).orderBy(asc(stores.code))).map(toStore);
  }
  const rows = await db
    .select({ code: stores.code, name: stores.name, location: stores.location, isActive: stores.isActive })
    .from(userStores)
    .innerJoin(stores, eq(stores.code, userStores.storeId))
    .where(and(eq(userStores.userId, user.id), eq(stores.isActive, true)))
    .orderBy(asc(stores.code));
  return rows;
}

/** Store codes per user id (only codes of stores that exist). */
export async function storeCodesByUser(db: DB, userIds: string[]): Promise<Map<string, string[]>> {
  const out = new Map<string, string[]>();
  if (userIds.length === 0) return out;
  const rows = await db
    .select({ userId: userStores.userId, code: stores.code })
    .from(userStores)
    .innerJoin(stores, eq(stores.code, userStores.storeId))
    .where(inArray(userStores.userId, userIds))
    .orderBy(asc(stores.code));
  for (const r of rows) out.set(r.userId, [...(out.get(r.userId) ?? []), r.code]);
  return out;
}

/** Replaces a user's stores. Codes must exist; unknown codes are an error for the caller to report. */
export async function setUserStores(db: DB, userId: string, codes: string[]): Promise<string[]> {
  const unique = [...new Set(codes)];
  if (unique.length) {
    const found = await db.select({ code: stores.code }).from(stores).where(inArray(stores.code, unique));
    const known = new Set(found.map((f) => f.code));
    const missing = unique.filter((c) => !known.has(c));
    if (missing.length) return missing;
  }
  await db.delete(userStores).where(eq(userStores.userId, userId));
  if (unique.length) await db.insert(userStores).values(unique.map((storeId) => ({ userId, storeId })));
  return [];
}
