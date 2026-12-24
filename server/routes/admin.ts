import { asc, eq, inArray } from 'drizzle-orm';
import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { z } from 'zod';
import type { AdminUser } from '../../shared/types.js';
import { hashPassword, requireAdmin, requireUser } from '../auth/session.js';
import type { DB } from '../db/client.js';
import { stores, users } from '../db/schema.js';
import type { AppEnv } from '../env.js';
import { allStores, setUserStores, storeCodesByUser } from '../stores.js';
import { parseJson } from './validate.js';

const Password = z.string().min(8, 'at least 8 characters').max(200);
const StoreCode = z.string().trim().min(1).max(64).regex(/^[A-Za-z0-9_.-]+$/, 'letters, digits, ".", "-" or "_" only');
const StoreCodes = z.array(StoreCode).max(1000);

const CreateUser = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  name: z.string().trim().min(1).max(150),
  password: Password,
  role: z.enum(['admin', 'franchisee']),
  storeCodes: StoreCodes.optional(),
});

const UpdateUser = z.object({
  name: z.string().trim().min(1).max(150).optional(),
  password: Password.optional(),
  role: z.enum(['admin', 'franchisee']).optional(),
  isActive: z.boolean().optional(),
  storeCodes: StoreCodes.optional(),
});

const Location = z.string().trim().max(200).transform((v) => v || null);
const CreateStore = z.object({ code: StoreCode, name: z.string().trim().min(1).max(150), location: Location.optional() });
const UpdateStore = z.object({ name: z.string().trim().min(1).max(150).optional(), location: Location.optional(), isActive: z.boolean().optional() });

async function saveStores(db: DB, userId: string, codes: string[] | undefined) {
  if (codes === undefined) return;
  const missing = await setUserStores(db, userId, codes);
  if (missing.length) throw new HTTPException(400, { message: `Unknown store: ${missing.join(', ')}. Add it on the Stores page first.` });
}

async function loadUsers(db: DB, id?: string): Promise<AdminUser[]> {
  const rows = await (id
    ? db.select().from(users).where(eq(users.id, id))
    : db.select().from(users).orderBy(asc(users.name)));
  const codes = await storeCodesByUser(db, rows.map((u) => u.id));
  return rows.map((u) => ({
    id: u.id, email: u.email, name: u.name, role: u.role, isActive: u.isActive,
    createdAt: u.createdAt.toISOString(), storeCodes: codes.get(u.id) ?? [],
  }));
}

export const adminRoutes = new Hono<AppEnv>()
  .use(requireUser, requireAdmin)
  .get('/users', async (c) => c.json({ data: await loadUsers(c.var.db) }))
  .post('/users', async (c) => {
    const body = await parseJson(c, CreateUser);
    const [exists] = await c.var.db.select({ id: users.id }).from(users).where(eq(users.email, body.email));
    if (exists) throw new HTTPException(409, { message: 'A user with this email already exists' });
    if (body.storeCodes?.length) {
      const found = await c.var.db.select({ code: stores.code }).from(stores).where(inArray(stores.code, body.storeCodes));
      const missing = body.storeCodes.filter((x) => !found.some((f) => f.code === x));
      if (missing.length) throw new HTTPException(400, { message: `Unknown store: ${missing.join(', ')}. Add it on the Stores page first.` });
    }
    const [u] = await c.var.db.insert(users).values({
      email: body.email, name: body.name, role: body.role, passwordHash: await hashPassword(body.password),
    }).returning({ id: users.id });
    await saveStores(c.var.db, u.id, body.storeCodes);
    const [created] = await loadUsers(c.var.db, u.id);
    return c.json({ data: created }, 201);
  })
  .patch('/users/:id', async (c) => {
    const id = c.req.param('id');
    if (!z.string().uuid().safeParse(id).success) throw new HTTPException(404, { message: 'User not found' });
    const body = await parseJson(c, UpdateUser);
    const [current] = await loadUsers(c.var.db, id);
    if (!current) throw new HTTPException(404, { message: 'User not found' });
    if (id === c.var.user.id && (body.isActive === false || body.role === 'franchisee')) {
      throw new HTTPException(400, { message: 'You cannot turn off or demote your own account' });
    }
    await c.var.db.update(users).set({
      ...(body.name !== undefined && { name: body.name }),
      ...(body.role !== undefined && { role: body.role }),
      ...(body.isActive !== undefined && { isActive: body.isActive }),
      ...(body.password !== undefined && { passwordHash: await hashPassword(body.password) }),
      updatedAt: new Date(),
    }).where(eq(users.id, id));
    await saveStores(c.var.db, id, body.storeCodes);
    const [updated] = await loadUsers(c.var.db, id);
    return c.json({ data: updated });
  })
  .get('/stores', async (c) => c.json({ data: await allStores(c.var.db) }))
  .post('/stores', async (c) => {
    const body = await parseJson(c, CreateStore);
    const [exists] = await c.var.db.select({ code: stores.code }).from(stores).where(eq(stores.code, body.code));
    if (exists) throw new HTTPException(409, { message: `Store ${body.code} already exists` });
    await c.var.db.insert(stores).values({ code: body.code, name: body.name, location: body.location ?? null });
    return c.json({ data: { code: body.code, name: body.name, location: body.location ?? null, isActive: true } }, 201);
  })
  .patch('/stores/:code', async (c) => {
    const code = c.req.param('code');
    const body = await parseJson(c, UpdateStore);
    const [found] = await c.var.db.select().from(stores).where(eq(stores.code, code));
    if (!found) throw new HTTPException(404, { message: 'Store not found' });
    await c.var.db.update(stores).set({
      ...(body.name !== undefined && { name: body.name }),
      ...(body.location !== undefined && { location: body.location }),
      ...(body.isActive !== undefined && { isActive: body.isActive }),
    }).where(eq(stores.code, code));
    const [s] = await c.var.db.select().from(stores).where(eq(stores.code, code));
    return c.json({ data: { code: s.code, name: s.name, location: s.location, isActive: s.isActive } });
  });
