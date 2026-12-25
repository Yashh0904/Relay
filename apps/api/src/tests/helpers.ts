import { sql } from "drizzle-orm";
import { db } from "../infrastructure/database/client.js";
import { users, workspaceMembers } from "../infrastructure/database/index.js";
import { DATABASE_URL } from "../env.js";
import request from "supertest";
import { app } from "../app.js";
import type { WorkspaceRole } from "../shared/types/express.js";

export async function resetDb() {
  // Hard guard so tests can never truncate dev/prod databases
  if (!DATABASE_URL.includes("test")) {
    throw new Error(`Refusing to truncate non-test database: ${DATABASE_URL}`);
  }

  await db.execute(
    sql`TRUNCATE TABLE issues, projects, workspace_members, workspaces, users RESTART IDENTITY CASCADE`
  );
}

export async function createTestUser(overrides: {
  clerkUserId?: string;
  email?: string;
  name?: string;
} = {}) {
  const id = Math.random().toString(36).slice(2, 8);
  const [user] = await db
    .insert(users)
    .values({
      clerkUserId: overrides.clerkUserId ?? `clerk_${id}`,
      email: overrides.email ?? `user_${id}@test.com`,
      name: overrides.name ?? `Test User ${id}`,
    })
    .returning();

  if (!user) throw new Error("Failed to seed test user");
  return user;
}

export async function createWorkspaceAs(user: { clerkUserId: string }, name = "Acme") {
  const res = await request(app)
    .post("/api/workspace")
    .set("Authorization", `Bearer ${user.clerkUserId}`)
    .send({ name });

  return res.body.workspace;
}

export async function addMemberToWorkspace(
  workspaceId: string,
  userId: string,
  role: WorkspaceRole = "member"
) {
  const [membership] = await db
    .insert(workspaceMembers)
    .values({ workspaceId, userId, role })
    .onConflictDoNothing()
    .returning();

  return membership;
}

export async function createProjectAs(
  user: { clerkUserId: string },
  workspaceId: string,
  name = "Core API"
) {
  const res = await request(app)
    .post(`/api/workspace/${workspaceId}/projects`)
    .set("Authorization", `Bearer ${user.clerkUserId}`)
    .send({ name });

  return res.body.project;
}
