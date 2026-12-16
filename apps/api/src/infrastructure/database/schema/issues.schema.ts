import { foreignKey, index, pgEnum, pgTable, text, timestamp, uniqueIndex, uuid, varchar } from "drizzle-orm/pg-core";
import { workspaces } from "./workspaces.schema.js";
import { projects } from "./projects.schema.js";
import { users } from "./users.schema.js";
import { workspaceMembers } from "./workspaceMembers.schema.js";

export const issueStatusEnum = pgEnum('issue_status', ['todo', 'in_progress', 'done']);
export const issuePriorityEnum = pgEnum('issue_priority', ['low', 'medium', 'high', 'urgent', 'none'])

export const issues = pgTable('issues', {
  id: uuid('id')
    .defaultRandom()
    .primaryKey(),
  workspaceId: uuid('workspace_id')
    .references(() => workspaces.id, { onDelete: 'cascade', onUpdate: 'cascade' })
    .notNull(),
  projectId: uuid('project_id')
    .references(() => projects.id, { onDelete: 'cascade', onUpdate: 'cascade' })
    .notNull(),
  creatorId: uuid('creator_id')
    .references(() => users.id, { onDelete: 'set null' }),
  assigneeId: uuid('assignee_id')
    .references(() => users.id, { onDelete: 'set null' }),
  title: varchar('title', {length: 255})
    .notNull(),
  description: text('description'),
  slug: varchar('slug', {length: 255})
    .notNull(),
  status: issueStatusEnum('status')
    .default('todo')
    .notNull(),
  priority: issuePriorityEnum('priority')
    .default('none')
    .notNull(),
  createdAt: timestamp('created_at', { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .defaultNow()
    .notNull()
    .$onUpdate(() => new Date())
}, (table) => [
  index('issues_project_id_idx').on(table.projectId),
  index('issues_assignee_id_idx').on(table.assigneeId),
  uniqueIndex('issue_workspace_slug_idx').on(table.workspaceId, table.slug)
]);