import { index, pgEnum, pgTable, primaryKey, timestamp, uuid } from "drizzle-orm/pg-core";
import { users } from "./users.schema.js";
import { workspaces } from "./workspaces.schema.js";

export const workspaceRoleEnum = pgEnum('workspace_role', ['owner', 'admin', 'member'])

export const workspaceMembers = pgTable('workspace_members', {
  userId: uuid('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  workspaceId: uuid('workspace_id')
    .references(() => workspaces.id, { onDelete: 'cascade' })
    .notNull(),
  role: workspaceRoleEnum('role')
    .default('member')
    .notNull(),
  createdAt: timestamp('created_at', { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .defaultNow()
    .notNull()
    .$onUpdate(() => new Date())
}, (table) => [
  primaryKey({ name: "workspace_members_pk", columns: [table.userId, table.workspaceId] }),
  index('workspace_members_workspace_id_idx').on(table.workspaceId)
]);