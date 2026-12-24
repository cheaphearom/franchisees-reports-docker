import { boolean, pgTable, primaryKey, text, timestamp, uuid, varchar } from 'drizzle-orm/pg-core';

/** People who can log in to the reports app. Report data itself is not stored here. */
export const users = pgTable('users', {
  id: uuid('id').primaryKey().defaultRandom(),
  email: varchar('email', { length: 254 }).notNull().unique(),
  name: varchar('name', { length: 150 }).notNull(),
  passwordHash: text('password_hash').notNull(),
  /** admin: sees the reports and manages users. franchisee: sees the reports. */
  role: varchar('role', { length: 20, enum: ['admin', 'franchisee'] }).notNull().default('franchisee'),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

/** Stores, added by an admin. The code is the store number in SQL Server (Store_No), e.g. F001. */
export const stores = pgTable('stores', {
  code: varchar('code', { length: 64 }).primaryKey(),
  name: varchar('name', { length: 150 }).notNull(),
  /** Where the store is, e.g. "Chamkarmon, Phnom Penh"; shown when the store is picked */
  location: varchar('location', { length: 200 }),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Which stores each franchisee can see. store_id is the store code (stores.code). Older rows hold ids from the
 * POS API; they match no store and are replaced the next time the user is saved.
 */
export const userStores = pgTable(
  'user_stores',
  {
    userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    storeId: varchar('store_id', { length: 64 }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.storeId] })],
);

export type UserRow = typeof users.$inferSelect;
export type StoreRow = typeof stores.$inferSelect;
