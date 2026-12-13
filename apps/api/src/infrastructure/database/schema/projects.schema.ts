import { pgTable, timestamp, uniqueIndex, uuid, varchar } from "drizzle-orm/pg-core";
import { workspaces } from "./workspaces.schema.js";

export const projects = pgTable('projects', {
  id: uuid('id')
    .defaultRandom()
    .primaryKey(),
  workspaceId: uuid('workspace_id')
    .references(() => workspaces.id, { onDelete: 'cascade', onUpdate: 'cascade' })
    .notNull(),
  name: varchar('name', {length: 255})
    .notNull(),
  slug: varchar('slug', {length: 255})
    .notNull(),
  createdAt: timestamp('created_at', { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .defaultNow()
    .notNull()
    .$onUpdate(() => new Date())
}, (table) => [
  uniqueIndex('projects_workspace_slug_idx').on(table.workspaceId, table.slug)
]);