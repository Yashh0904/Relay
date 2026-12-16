import { pgTable, text, timestamp, uuid, varchar } from "drizzle-orm/pg-core";

export const users = pgTable('users', {
  id: uuid('id')
    .defaultRandom()
    .primaryKey(),
  clerkUserId: text('clerk_user_id')
    .notNull()
    .unique(),
  email: varchar('email', {length: 255})
    .notNull()
    .unique(),
  name: varchar('name', {length: 255}),
  avatarUrl: text('avatar_url'),
  createdAt: timestamp('created_at', { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .defaultNow()
    .notNull()
    .$onUpdate(() => new Date())
});

export const publicUserColumns = {
  id: users.id,
  email: users.email,
  name: users.name,
  avatarUrl: users.avatarUrl,
};