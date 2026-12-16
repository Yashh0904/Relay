import type { NextFunction, Request, Response } from "express";
import { AppError } from "../../shared/middleware/error.middleware.js";
import { getWorkspaceMember } from "../../shared/middleware/auth.middleware.js";
import { db } from "../../infrastructure/database/client.js";
import { projects } from "../../infrastructure/database/index.js";
import { and, eq } from "drizzle-orm";
import { createProjectSchema, updateProjectSchema } from "./projects.schema.js";
import { parseUuid } from "../../shared/utils/parseUuid.js";
import { generateSlug } from "../../shared/utils/generateSlug.js";

export const getAllProjects = async (req: Request, res: Response) => {
  const { workspaceId } = getWorkspaceMember(req);

  const userProjects = await db
    .select()
    .from(projects)
    .where(eq(projects.workspaceId, workspaceId));

  return res.status(200).json({ projects: userProjects });
};

export const getProjectById = async (req: Request, res: Response, next: NextFunction) => {
  const { workspaceId } = getWorkspaceMember(req);
  const projectId = parseUuid(req.params.projectId, "project ID");

  const [project] = await db
    .select()
    .from(projects)
    .where(and(eq(projects.id, projectId), eq(projects.workspaceId, workspaceId)));

  if (!project) {
    return next(new AppError(404, "No such project"));
  }

  return res.status(200).json({ project });
};

export const createProject = async (req: Request, res: Response, next: NextFunction) => {
  const { workspaceId } = getWorkspaceMember(req);

  const validation = createProjectSchema.safeParse(req.body);
  if (!validation.success) {
    return next(new AppError(400, "Invalid fields to create project"));
  }

  const data = validation.data;

  for (let attempt = 0; attempt < 5; attempt++) {
    const slug = generateSlug(data.name);
    try {
      const [project] = await db
        .insert(projects)
        .values({ workspaceId, name: data.name, slug })
        .returning();

      return res.status(201).json({ project });
    } catch (err) {
      const code =
        (err as { code?: string; cause?: { code?: string } })?.code ??
        (err as { cause?: { code?: string } })?.cause?.code;

      if (code === "23505") continue;
      throw err;
    }
  }

  return next(new AppError(500, "Could not create project"));
};

export const editProject = async (req: Request, res: Response, next: NextFunction) => {
  const { workspaceId } = getWorkspaceMember(req);
  const projectId = parseUuid(req.params.projectId, "project ID");

  const validation = updateProjectSchema.safeParse(req.body);
  if (!validation.success) {
    return next(new AppError(400, "Invalid fields to edit project"));
  }

  const [project] = await db
    .update(projects)
    .set({ name: validation.data.name })
    .where(and(eq(projects.id, projectId), eq(projects.workspaceId, workspaceId)))
    .returning();

  if (!project) {
    return next(new AppError(404, "No such project"));
  }

  return res.status(200).json({ project });
};

export const deleteProject = async (req: Request, res: Response, next: NextFunction) => {
  const { workspaceId } = getWorkspaceMember(req);
  const projectId = parseUuid(req.params.projectId, "project ID");

  const [deletedProject] = await db
    .delete(projects)
    .where(and(eq(projects.id, projectId), eq(projects.workspaceId, workspaceId)))
    .returning({ id: projects.id });

  if (!deletedProject) {
    return next(new AppError(404, "No such project"));
  }

  return res.status(204).end();
};
