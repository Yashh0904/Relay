import type { NextFunction, Request, Response } from "express";
import { AppError } from "../../shared/middleware/error.middleware.js";
import { getAuthUser, getWorkspaceMember } from "../../shared/middleware/auth.middleware.js";
import { db } from "../../infrastructure/database/client.js";
import { workspaceMembers, workspaces } from "../../infrastructure/database/index.js";
import { eq } from "drizzle-orm";
import { Workspace } from "./workspaces.schema.js";
import { generateSlug } from "../../shared/utils/generateSlug.js";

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

  const validation = Workspace.safeParse(req.body);
  if (!validation.success) {
    return next(new AppError(400, "Invalid fields to create workspace"));
  }

  const data = validation.data;

  for (let attempt = 0; attempt < 5; attempt++) {
    const slug = generateSlug(data.name);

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

  const validation = Workspace.safeParse(req.body);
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
