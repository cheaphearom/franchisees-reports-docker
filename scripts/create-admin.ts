// Creates the first admin from ADMIN_EMAIL, ADMIN_NAME and ADMIN_PASSWORD (or resets that admin's password).
import { eq } from 'drizzle-orm';
import { requiredEnv } from '../server/config.js';
import { hashPassword } from '../server/auth/session.js';
import { postgresDb } from '../server/db/client.js';
import { users } from '../server/db/schema.js';

const email = requiredEnv('ADMIN_EMAIL').trim().toLowerCase();
const name = process.env.ADMIN_NAME?.trim() || 'Admin';
const password = requiredEnv('ADMIN_PASSWORD');
if (password.length < 8) throw new Error('ADMIN_PASSWORD must be at least 8 characters');

const { db, pool } = postgresDb();
const passwordHash = await hashPassword(password);
const [existing] = await db.select({ id: users.id }).from(users).where(eq(users.email, email));
if (existing) {
  await db.update(users).set({ passwordHash, role: 'admin', isActive: true, updatedAt: new Date() }).where(eq(users.id, existing.id));
  console.log(`Updated admin ${email}`);
} else {
  await db.insert(users).values({ email, name, passwordHash, role: 'admin' });
  console.log(`Created admin ${email}`);
}
await pool.end();
console.log('Remove ADMIN_PASSWORD from .env now.');
