import { beforeEach, describe, expect, test, vi } from "vitest";
import request from "supertest";
import { eq } from "drizzle-orm";
import { app } from "../app.js";
import { db } from "../infrastructure/database/client.js";
import { issues } from "../infrastructure/database/index.js";
import {
  addMemberToWorkspace,
  createProjectAs,
  createTestUser,
  createWorkspaceAs,
  resetDb,
} from "./helpers.js";

vi.mock("@clerk/backend", () => ({
  verifyToken: vi.fn(async (token: string) => {
    if (token === "invalid") throw new Error("Invalid token");
    return { sub: token };
  }),
  // Stubbed because infrastructure/auth/clerk.ts calls createClerkClient at module load
  createClerkClient: vi.fn(() => ({})),
}));

describe("issue tests", () => {
  let alice: Awaited<ReturnType<typeof createTestUser>>;
  let bob: Awaited<ReturnType<typeof createTestUser>>;

  beforeEach(async () => {
    await resetDb();
    alice = await createTestUser({ name: "Alice" });
    bob = await createTestUser({ name: "Bob" });
  });

  async function createIssueAs(
    user: { clerkUserId: string },
    workspaceId: string,
    payload: {
      projectId: string;
      assigneeId: string | null;
      title: string;
      description?: string;
      status?: "todo" | "in_progress" | "done";
      priority?: "low" | "medium" | "high" | "urgent" | "none";
    }
  ) {
    return request(app)
      .post(`/api/workspace/${workspaceId}/issues`)
      .set("Authorization", `Bearer ${user.clerkUserId}`)
      .send({
        description: "Test issue description",
        ...payload,
      });
  }

  test("creates issue with caller as creatorId and supports unassigned creation", async () => {
    const workspace = await createWorkspaceAs(alice, "Acme");
    const project = await createProjectAs(alice, workspace.id, "Core API");

    const res = await createIssueAs(alice, workspace.id, {
      projectId: project.id,
      assigneeId: null,
      title: "Fix login bug",
      priority: "high",
    });

    expect(res.status).toBe(201);
    expect(res.body.issue.creatorId).toBe(alice.id);
    expect(res.body.issue.assigneeId).toBeNull();
    expect(res.body.issue.status).toBe("todo");
    expect(res.body.issue.priority).toBe("high");
    expect(res.body.issue.slug).toMatch(/^fix-login-bug-/);
  });

  test("rejects cross-workspace projectId and non-member assigneeId on create", async () => {
    const workspaceA = await createWorkspaceAs(alice, "Workspace A");
    const workspaceB = await createWorkspaceAs(alice, "Workspace B");
    const projectInA = await createProjectAs(alice, workspaceA.id, "Project A");
    const projectInB = await createProjectAs(alice, workspaceB.id, "Project B");

    const crossProject = await createIssueAs(alice, workspaceA.id, {
      projectId: projectInB.id,
      assigneeId: null,
      title: "Cross project leak",
    });
    expect(crossProject.status).toBe(404);

    // Bob is not a member of Workspace A
    const crossAssignee = await createIssueAs(alice, workspaceA.id, {
      projectId: projectInA.id,
      assigneeId: bob.id,
      title: "Stranger assignee",
    });
    expect(crossAssignee.status).toBe(404);
  });

  test("partial PATCH: member can update, omit keeps assignee, null unassigns, empty returns 400", async () => {
    const workspace = await createWorkspaceAs(alice, "Acme");
    const project = await createProjectAs(alice, workspace.id, "Core API");
    await addMemberToWorkspace(workspace.id, bob.id, "member");

    const created = await createIssueAs(alice, workspace.id, {
      projectId: project.id,
      assigneeId: bob.id,
      title: "Move me",
    });
    const issueId = created.body.issue.id;

    const emptyPatch = await request(app)
      .patch(`/api/workspace/${workspace.id}/issues/${issueId}`)
      .set("Authorization", `Bearer ${bob.clerkUserId}`)
      .send({});
    expect(emptyPatch.status).toBe(400);

    // Omitting assigneeId must leave Bob assigned
    const statusPatch = await request(app)
      .patch(`/api/workspace/${workspace.id}/issues/${issueId}`)
      .set("Authorization", `Bearer ${bob.clerkUserId}`)
      .send({ status: "in_progress" });
    expect(statusPatch.status).toBe(200);
    expect(statusPatch.body.updatedIssue.status).toBe("in_progress");
    expect(statusPatch.body.updatedIssue.assigneeId).toBe(bob.id);

    // Explicit null must unassign
    const unassignPatch = await request(app)
      .patch(`/api/workspace/${workspace.id}/issues/${issueId}`)
      .set("Authorization", `Bearer ${bob.clerkUserId}`)
      .send({ assigneeId: null });
    expect(unassignPatch.status).toBe(200);
    expect(unassignPatch.body.updatedIssue.assigneeId).toBeNull();
  });

  test("filters issues by status/priority and paginates results", async () => {
    const workspace = await createWorkspaceAs(alice, "Acme");
    const project = await createProjectAs(alice, workspace.id, "Core API");

    await createIssueAs(alice, workspace.id, { projectId: project.id, assigneeId: null, title: "A", status: "todo", priority: "low" });
    await createIssueAs(alice, workspace.id, { projectId: project.id, assigneeId: null, title: "B", status: "in_progress", priority: "high" });
    await createIssueAs(alice, workspace.id, { projectId: project.id, assigneeId: null, title: "C", status: "in_progress", priority: "high" });
    await createIssueAs(alice, workspace.id, { projectId: project.id, assigneeId: null, title: "D", status: "in_progress", priority: "high" });

    const filtered = await request(app)
      .get(`/api/workspace/${workspace.id}/issues?status=in_progress&priority=high&page=1&limit=2`)
      .set("Authorization", `Bearer ${alice.clerkUserId}`);
    expect(filtered.status).toBe(200);
    expect(filtered.body).toHaveLength(2);

    const page2 = await request(app)
      .get(`/api/workspace/${workspace.id}/issues?status=in_progress&priority=high&page=2&limit=2`)
      .set("Authorization", `Bearer ${alice.clerkUserId}`);
    expect(page2.status).toBe(200);
    expect(page2.body).toHaveLength(1);
  });

  test("removing a member unassigns their issues while keeping creatorId intact", async () => {
    const workspace = await createWorkspaceAs(alice, "Acme");
    const project = await createProjectAs(alice, workspace.id, "Core API");
    await addMemberToWorkspace(workspace.id, bob.id, "member");

    const created = await createIssueAs(bob, workspace.id, {
      projectId: project.id,
      assigneeId: bob.id,
      title: "Bob's task",
    });
    const issueId = created.body.issue.id;

    const removeRes = await request(app)
      .delete(`/api/workspace/${workspace.id}/members/${bob.id}`)
      .set("Authorization", `Bearer ${alice.clerkUserId}`);
    expect(removeRes.status).toBe(204);

    const [issueInDb] = await db.select().from(issues).where(eq(issues.id, issueId));
    expect(issueInDb?.assigneeId).toBeNull();
    expect(issueInDb?.creatorId).toBe(bob.id);
  });
});
