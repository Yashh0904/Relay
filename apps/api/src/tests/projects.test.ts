import { beforeEach, describe, expect, test, vi } from "vitest";
import request from "supertest";
import { app } from "../app.js";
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
  createClerkClient: vi.fn(() => ({})),
}));

describe("project tests", () => {
  let alice: Awaited<ReturnType<typeof createTestUser>>;
  let bob: Awaited<ReturnType<typeof createTestUser>>;

  beforeEach(async () => {
    await resetDb();
    alice = await createTestUser({ name: "Alice" });
    bob = await createTestUser({ name: "Bob" });
  });

  test("create project returns 201 with slug", async () => {
    const workspace = await createWorkspaceAs(alice, "Acme");

    const res = await request(app)
      .post(`/api/workspace/${workspace.id}/projects`)
      .set("Authorization", `Bearer ${alice.clerkUserId}`)
      .send({ name: "Core API" });

    expect(res.status).toBe(201);
    expect(res.body.project.name).toBe("Core API");
    expect(res.body.project.workspaceId).toBe(workspace.id);
    expect(res.body.project.slug).toMatch(/^core-api-/);
  });

  test("rejects empty project name", async () => {
    const workspace = await createWorkspaceAs(alice, "Acme");

    const res = await request(app)
      .post(`/api/workspace/${workspace.id}/projects`)
      .set("Authorization", `Bearer ${alice.clerkUserId}`)
      .send({ name: "   " });

    expect(res.status).toBe(400);
  });

  test("list projects is scoped to workspace", async () => {
    const workspaceA = await createWorkspaceAs(alice, "Workspace A");
    const workspaceB = await createWorkspaceAs(alice, "Workspace B");
    await createProjectAs(alice, workspaceA.id, "Alpha");
    await createProjectAs(alice, workspaceB.id, "Beta");

    const res = await request(app)
      .get(`/api/workspace/${workspaceA.id}/projects`)
      .set("Authorization", `Bearer ${alice.clerkUserId}`);

    expect(res.status).toBe(200);
    expect(res.body.projects).toHaveLength(1);
    expect(res.body.projects[0].name).toBe("Alpha");
  });

  test("cannot fetch project from another workspace", async () => {
    const workspaceA = await createWorkspaceAs(alice, "Workspace A");
    const workspaceB = await createWorkspaceAs(alice, "Workspace B");
    const projectInB = await createProjectAs(alice, workspaceB.id, "Secret");

    const res = await request(app)
      .get(`/api/workspace/${workspaceA.id}/projects/${projectInB.id}`)
      .set("Authorization", `Bearer ${alice.clerkUserId}`);

    expect(res.status).toBe(404);
  });

  test("non-member cannot access workspace projects", async () => {
    const workspace = await createWorkspaceAs(alice, "Acme");
    const project = await createProjectAs(alice, workspace.id, "Core API");

    const res = await request(app)
      .get(`/api/workspace/${workspace.id}/projects/${project.id}`)
      .set("Authorization", `Bearer ${bob.clerkUserId}`);

    expect(res.status).toBe(404);
  });

  test("rejects invalid project UUID", async () => {
    const workspace = await createWorkspaceAs(alice, "Acme");

    const res = await request(app)
      .get(`/api/workspace/${workspace.id}/projects/not-a-uuid`)
      .set("Authorization", `Bearer ${alice.clerkUserId}`);

    expect(res.status).toBe(400);
  });

  test("admin can update project, member cannot", async () => {
    const workspace = await createWorkspaceAs(alice, "Acme");
    const project = await createProjectAs(alice, workspace.id, "Core API");
    await addMemberToWorkspace(workspace.id, bob.id, "member");

    const memberRes = await request(app)
      .patch(`/api/workspace/${workspace.id}/projects/${project.id}`)
      .set("Authorization", `Bearer ${bob.clerkUserId}`)
      .send({ name: "Blocked" });
    expect(memberRes.status).toBe(403);

    const ownerRes = await request(app)
      .patch(`/api/workspace/${workspace.id}/projects/${project.id}`)
      .set("Authorization", `Bearer ${alice.clerkUserId}`)
      .send({ name: "Core API v2" });
    expect(ownerRes.status).toBe(200);
    expect(ownerRes.body.project.name).toBe("Core API v2");
  });

  test("owner can delete project, admin cannot, second delete returns 404", async () => {
    const workspace = await createWorkspaceAs(alice, "Acme");
    const project = await createProjectAs(alice, workspace.id, "Core API");
    await addMemberToWorkspace(workspace.id, bob.id, "admin");

    const adminRes = await request(app)
      .delete(`/api/workspace/${workspace.id}/projects/${project.id}`)
      .set("Authorization", `Bearer ${bob.clerkUserId}`);
    expect(adminRes.status).toBe(403);

    const ownerRes = await request(app)
      .delete(`/api/workspace/${workspace.id}/projects/${project.id}`)
      .set("Authorization", `Bearer ${alice.clerkUserId}`);
    expect(ownerRes.status).toBe(204);

    const secondRes = await request(app)
      .delete(`/api/workspace/${workspace.id}/projects/${project.id}`)
      .set("Authorization", `Bearer ${alice.clerkUserId}`);
    expect(secondRes.status).toBe(404);
  });

  
});
