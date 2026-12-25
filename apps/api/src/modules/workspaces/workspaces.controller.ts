import type { NextFunction, Request, Response } from "express";
import { AppError } from "../../shared/middleware/error.middleware.js";
import { getAuthUser, getWorkspaceMember } from "../../shared/middleware/auth.middleware.js";
import { db } from "../../infrastructure/database/client.js";
import { issues, publicUserColumns, users, workspaceMembers, workspaces } from "../../infrastructure/database/index.js";
import { and, eq } from "drizzle-orm";
import { addWorkspaceMemberSchema, createWorkspaceSchema, updateMemberRoleSchema, updateWorkspaceSchema } from "./workspaces.schema.js";
import { generateSlug } from "../../shared/utils/generateSlug.js";
import { parseUuid } from "../../shared/utils/parseUuid.js";

export const getAllWorkspaces = async (req: Request, res: Response) => {
  const user = getAuthUser(req);

  const userWorkspaces = await db
    .select()
    .from(workspaceMembers)
    .innerJoin(workspaces, eq(workspaceMembers.workspaceId, workspaces.id))
    .where(eq(workspaceMembers.userId, user.id));

  return res.status(200).json({ userWorkspaces });
};

export const getWorkspaceById = async (req: Request, res: Response, next: NextFunction) => {
  const { workspaceId, role } = getWorkspaceMember(req);

  const [workspace] = await db
    .select()
    .from(workspaces)
    .where(eq(workspaces.id, workspaceId));

  if (!workspace) {
    return next(new AppError(404, "No such workspace"));
  }

  return res.status(200).json({ workspace, role });
};

export const createWorkspace = async (req: Request, res: Response, next: NextFunction) => {
  const user = getAuthUser(req);

  const validation = createWorkspaceSchema.safeParse(req.body);
  if (!validation.success) {
    return next(new AppError(400, "Invalid fields to create workspace"));
  }

  const data = validation.data;

  for (let attempt = 0; attempt < 5; attempt++) {
    const slug = generateSlug(data.name);

    // Retry loop stays outside the transaction — a failed query aborts the Postgres tx
    try {
      const result = await db.transaction(async (tx) => {
        const [workspace] = await tx
          .insert(workspaces)
          .values({ name: data.name, slug })
          .returning();

        if (!workspace) {
          throw new Error("Workspace creation failed");
        }

        const [membership] = await tx
          .insert(workspaceMembers)
          .values({ userId: user.id, workspaceId: workspace.id, role: "owner" })
          .returning();

        if (!membership) {
          throw new Error("Workspace creation failed");
        }

        return { workspace, membership };
      });

      return res.status(201).json({
        workspace: result.workspace,
        membership: result.membership,
      });
    } catch (error) {
      const code =
        (error as { code?: string; cause?: { code?: string } })?.code ??
        (error as { cause?: { code?: string } })?.cause?.code;

      if (code === "23505") continue;
      throw error;
    }
  }

  return next(new AppError(500, "Could not create workspace"));
};

export const editWorkspace = async (req: Request, res: Response, next: NextFunction) => {
  const { workspaceId } = getWorkspaceMember(req);

  const validation = updateWorkspaceSchema.safeParse(req.body);
  if (!validation.success) {
    return next(new AppError(400, "Invalid fields to edit workspace"));
  }

  const [workspace] = await db
    .update(workspaces)
    .set({ name: validation.data.name })
    .where(eq(workspaces.id, workspaceId))
    .returning();

  if (!workspace) {
    return next(new AppError(404, "No such workspace"));
  }

  return res.status(200).json({ workspace });
};

export const deleteWorkspace = async (req: Request, res: Response, next: NextFunction) => {
  const { workspaceId } = getWorkspaceMember(req);

  const [deletedWorkspace] = await db
    .delete(workspaces)
    .where(eq(workspaces.id, workspaceId))
    .returning({ id: workspaces.id });

  if (!deletedWorkspace) {
    return next(new AppError(404, "No such workspace"));
  }

  return res.status(204).end();
};

export const getAllWorkspaceMembers = async (req: Request, res: Response, next: NextFunction) => {
  const { workspaceId } = getWorkspaceMember(req);

  const members = await db
    .select({
      ...publicUserColumns,
      role: workspaceMembers.role,
      joinedAt: workspaceMembers.createdAt,
    })
    .from(workspaceMembers)
    .innerJoin(users, eq(workspaceMembers.userId, users.id))
    .where(eq(workspaceMembers.workspaceId, workspaceId));

  return res.status(200).json(members);
}

export const addWorkspaceMember = async (req: Request, res: Response, next: NextFunction) => {
  const { workspaceId } = getWorkspaceMember(req);

  const validation = addWorkspaceMemberSchema.safeParse(req.body);
  if (!validation.success) {
    return next(new AppError(400, "Invalid email"));
  }

  const data = validation.data;

  const [user] = await db
    .select(publicUserColumns)
    .from(users)
    .where(eq(users.email, data.email));

  if(!user) {
    return next(new AppError(404, "This user does not exist"));
  }

  const addedUser = await db
    .insert(workspaceMembers)
    .values({ userId: user.id, workspaceId })
    .onConflictDoNothing()
    .returning();

  if(addedUser.length === 0) {
    return next(new AppError(409, "User already a part of the workspace"));
  }

  return res.status(201).json({user, membership: addedUser[0]})
}

export const updateMemberRole = async (req: Request, res: Response, next: NextFunction) => {
  const { workspaceId } = getWorkspaceMember(req);
  const userId = parseUuid(req.params.userId, "user ID");

  const reqUser = getAuthUser(req);
  if(userId === reqUser.id){
    return next(new AppError(403, "Unauthorized"));
  }

  const validation = updateMemberRoleSchema.safeParse(req.body);
  if (!validation.success) {
    return next(new AppError(400, "Invalid role"));
  }

  const data = validation.data;

  const [user] = await db
    .select(publicUserColumns)
    .from(users)
    .where(eq(users.id, userId));

  if(!user) {
    return next(new AppError(404, "This user does not exist"));
  }

  const [updatedRole] = await db
    .update(workspaceMembers)
    .set({role: data.role})
    .where(and(
      eq(workspaceMembers.userId, user.id),
      eq(workspaceMembers.workspaceId, workspaceId)
    ))
    .returning();

  if(!updatedRole) {
    return next(new AppError(404, "This user is not a part of this workspace"));
  }

  return res.status(200).json({user, membership: updatedRole})
}

export const removeWorkspaceMember = async (req: Request, res: Response, next: NextFunction) => {
  const { workspaceId } = getWorkspaceMember(req);
  const userId = parseUuid(req.params.userId, "user ID");

  const reqUser = getAuthUser(req);
  if (userId === reqUser.id) { // Self-removal uses DELETE /members/me (enforces last-owner lock)
    return next(new AppError(403, "Unauthorized"));
  }

  const [user] = await db
    .select(publicUserColumns)
    .from(users)
    .where(eq(users.id, userId));

  if(!user) {
    return next(new AppError(404, "This user does not exist"));
  }

  const removedUser = await db.transaction(async (tx) => {
    const [removed] = await tx
      .delete(workspaceMembers)
      .where(and(
        eq(workspaceMembers.userId, userId),
        eq(workspaceMembers.workspaceId, workspaceId)
      ))
      .returning();

    if (!removed) return null;

    // Clear assigneeId explicitly because the FK references users.id, not workspace_members
    await tx
      .update(issues)
      .set({ assigneeId: null })
      .where(and(
        eq(issues.workspaceId, workspaceId),
        eq(issues.assigneeId, userId)
      ));

    return removed;
  });

  if (!removedUser) {
    return next(new AppError(404, "User is not a part of this workspace"));
  }

  return res.status(204).end();
}

export const leaveWorkspace = async (req: Request, res: Response, next: NextFunction) => {
  const user = getAuthUser(req);
  const { workspaceId, role } = getWorkspaceMember(req);

  await db.transaction(async (tx) => {
    if (role === "owner") {
    
      // Lock owner rows instead of COUNT(*) — Postgres forbids FOR UPDATE on aggregates
      const owners = await tx
        .select({ userId: workspaceMembers.userId })
        .from(workspaceMembers)
        .where(and(
          eq(workspaceMembers.workspaceId, workspaceId),
          eq(workspaceMembers.role, "owner")
        ))
        .for("update");

      if (owners.length <= 1) {
        throw new AppError(409, "You are the only owner. Consider adding a new owner before leaving.");
      }
    }

    await tx
      .delete(workspaceMembers)
      .where(and(
        eq(workspaceMembers.workspaceId, workspaceId),
        eq(workspaceMembers.userId, user.id)
      ));

    await tx
      .update(issues)
      .set({ assigneeId: null })
      .where(and(
        eq(issues.workspaceId, workspaceId),
        eq(issues.assigneeId, user.id)
      ));
  });

  return res.status(204).end();
}