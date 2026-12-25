import { beforeEach, describe, expect, test, vi } from "vitest";
import { addMemberToWorkspace, createTestUser, createWorkspaceAs, resetDb } from "./helpers.js";
import request from "supertest";
import { app } from "../app.js";
import { db } from "../infrastructure/database/client.js";
import { workspaceMembers } from "../infrastructure/database/index.js";
import { and, eq } from "drizzle-orm";

vi.mock("@clerk/backend", () => ({
  verifyToken: vi.fn(async (token: string) => {
    if (token === "invalid") throw new Error("Invalid token");
    return { sub: token };
  }),
  // Stubbed because infrastructure/auth/clerk.ts calls createClerkClient at module load
  createClerkClient: vi.fn(() => ({})),
}));

describe("workspace tests", () => {
  let alice: Awaited<ReturnType<typeof createTestUser>>;
  let bob: Awaited<ReturnType<typeof createTestUser>>;

  beforeEach(async () => {
    await resetDb();
    alice = await createTestUser({ name: "Alice" });
    bob = await createTestUser({ name: "Bob" });
  });

  test("create workspace", async () => {
    const res = await request(app)
      .post("/api/workspace")
      .set("Authorization", `Bearer ${alice.clerkUserId}`)
      .send({ name: "Test Workspace" });

    expect(res.status).toBe(201);
    expect(res.body.workspace.name).toBe("Test Workspace");
    expect(res.body.membership.role).toBe("owner");
  });

  test("authentication", async () => {
    const workspace = await createWorkspaceAs(alice);

    const res = await request(app)
      .get(`/api/workspace/${workspace.id}`)
      .set("Authorization", "Bearer invalid");

    expect(res.status).toBe(401);
    expect(res.body.message).toBe("Token not verified");
  });

  test("list workspaces only returns caller's workspaces", async () => {
    await createWorkspaceAs(alice, "Alice Team");

    const aliceRes = await request(app)
      .get("/api/workspace")
      .set("Authorization", `Bearer ${alice.clerkUserId}`);
    const bobRes = await request(app)
      .get("/api/workspace")
      .set("Authorization", `Bearer ${bob.clerkUserId}`);

    expect(aliceRes.status).toBe(200);
    expect(aliceRes.body.userWorkspaces).toHaveLength(1);
    expect(bobRes.status).toBe(200);
    expect(bobRes.body.userWorkspaces).toHaveLength(0);
  });

  test("Bob cannot read Alice's workspace", async () => {
    const workspace = await createWorkspaceAs(alice, "Acme");

    const res = await request(app)
      .get(`/api/workspace/${workspace.id}`)
      .set("Authorization", `Bearer ${bob.clerkUserId}`);

    expect(res.status).toBe(404);
  });

  test("rejects invalid workspace UUID", async () => {
    const res = await request(app)
      .get("/api/workspace/not-a-uuid")
      .set("Authorization", `Bearer ${alice.clerkUserId}`);

    expect(res.status).toBe(400);
  });

  test("owner and admin can rename workspace, member cannot", async () => {
    const workspace = await createWorkspaceAs(alice, "Acme");
    await addMemberToWorkspace(workspace.id, bob.id, "member");

    const memberRes = await request(app)
      .patch(`/api/workspace/${workspace.id}`)
      .set("Authorization", `Bearer ${bob.clerkUserId}`)
      .send({ name: "Nope" });
    expect(memberRes.status).toBe(403);

    const ownerRes = await request(app)
      .patch(`/api/workspace/${workspace.id}`)
      .set("Authorization", `Bearer ${alice.clerkUserId}`)
      .send({ name: "Acme Labs" });
    expect(ownerRes.status).toBe(200);
    expect(ownerRes.body.workspace.name).toBe("Acme Labs");
  });

  test("rejects empty workspace name on update", async () => {
    const workspace = await createWorkspaceAs(alice, "Acme");

    const res = await request(app)
      .patch(`/api/workspace/${workspace.id}`)
      .set("Authorization", `Bearer ${alice.clerkUserId}`)
      .send({ name: "   " });

    expect(res.status).toBe(400);
  });

  test("Bob cannot delete Alice's workspace", async () => {
    const workspace = await createWorkspaceAs(alice, "Acme");
    await addMemberToWorkspace(workspace.id, bob.id, "member");

    const res = await request(app)
      .delete(`/api/workspace/${workspace.id}`)
      .set("Authorization", `Bearer ${bob.clerkUserId}`);

    expect(res.status).toBe(403);
  });

  test("owner can delete workspace, second delete returns 404", async () => {
    const workspace = await createWorkspaceAs(alice, "Acme");

    const first = await request(app)
      .delete(`/api/workspace/${workspace.id}`)
      .set("Authorization", `Bearer ${alice.clerkUserId}`);
    expect(first.status).toBe(204);

    const second = await request(app)
      .delete(`/api/workspace/${workspace.id}`)
      .set("Authorization", `Bearer ${alice.clerkUserId}`);
    expect(second.status).toBe(404);
  });

  test("add member by email handles success, duplicate (409), and missing user (404)", async () => {
    const workspace = await createWorkspaceAs(alice, "Acme");

    const added = await request(app)
      .post(`/api/workspace/${workspace.id}/members`)
      .set("Authorization", `Bearer ${alice.clerkUserId}`)
      .send({ email: bob.email });
    expect(added.status).toBe(201);

    const duplicate = await request(app)
      .post(`/api/workspace/${workspace.id}/members`)
      .set("Authorization", `Bearer ${alice.clerkUserId}`)
      .send({ email: bob.email });
    expect(duplicate.status).toBe(409);

    const missing = await request(app)
      .post(`/api/workspace/${workspace.id}/members`)
      .set("Authorization", `Bearer ${alice.clerkUserId}`)
      .send({ email: "ghost@test.com" });
    expect(missing.status).toBe(404);
  });

  test("list members omits clerkUserId", async () => {
    const workspace = await createWorkspaceAs(alice, "Acme");
    await addMemberToWorkspace(workspace.id, bob.id, "member");

    const res = await request(app)
      .get(`/api/workspace/${workspace.id}/members`)
      .set("Authorization", `Bearer ${alice.clerkUserId}`);

    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(2);
    expect(res.body[0]).not.toHaveProperty("clerkUserId");
  });

  test("owner can remove member and cannot self-remove via :userId", async () => {
    const workspace = await createWorkspaceAs(alice, "Acme");
    await addMemberToWorkspace(workspace.id, bob.id, "member");

    const selfRes = await request(app)
      .delete(`/api/workspace/${workspace.id}/members/${alice.id}`)
      .set("Authorization", `Bearer ${alice.clerkUserId}`);
    expect(selfRes.status).toBe(403);

    const removeRes = await request(app)
      .delete(`/api/workspace/${workspace.id}/members/${bob.id}`)
      .set("Authorization", `Bearer ${alice.clerkUserId}`);
    expect(removeRes.status).toBe(204);
  });

  test("Last-owner race test", async () => {
    const workspace = await createWorkspaceAs(alice, "Acme");
    await addMemberToWorkspace(workspace.id, bob.id, "owner");

    const [resAlice, resBob] = await Promise.all([
      request(app)
        .delete(`/api/workspace/${workspace.id}/members/me`)
        .set("Authorization", `Bearer ${alice.clerkUserId}`),
      request(app)
        .delete(`/api/workspace/${workspace.id}/members/me`)
        .set("Authorization", `Bearer ${bob.clerkUserId}`),
    ]);

    const statuses = [resAlice.status, resBob.status].sort((a, b) => a - b);
    expect(statuses).toEqual([204, 409]);

    const remainingOwners = await db
      .select({ userId: workspaceMembers.userId })
      .from(workspaceMembers)
      .where(
        and(
          eq(workspaceMembers.workspaceId, workspace.id),
          eq(workspaceMembers.role, "owner")
        )
      );
    expect(remainingOwners).toHaveLength(1);
  });

  test('cross workspace invariants', async () => {
    const workspaceA = await createWorkspaceAs(alice, "First");
    const workspaceB = await createWorkspaceAs(alice, "Second");

    const addBob = await addMemberToWorkspace(workspaceB.id, bob.id);

    const res = await request(app)
      .get(`/api/workspace/${workspaceA.id}`)
      .set("Authorization", `Bearer ${bob.clerkUserId}`)

    expect(res.status).toBe(404);
  })
});
