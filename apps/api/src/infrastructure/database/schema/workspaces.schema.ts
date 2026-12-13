import { pgTable, timestamp, uuid, varchar } from "drizzle-orm/pg-core";

export const workspaces = pgTable('workspaces', {
  id: uuid('id')
    .defaultRandom()
    .primaryKey(),
  name: varchar('name', {length: 255})
    .notNull(),
  slug: varchar('slug', {length: 255})
    .notNull()
    .unique(),
  createdAt: timestamp('created_at', { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .defaultNow()
    .notNull()
    .$onUpdate(() => new Date())
});