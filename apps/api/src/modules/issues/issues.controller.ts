import type { NextFunction, Request, Response } from "express";
import { AppError } from "../../shared/middleware/error.middleware.js";
import { getAuthUser, getWorkspaceMember } from "../../shared/middleware/auth.middleware.js";
import { createIssueSchema, listIssuesQuerySchema, updateIssueSchema } from "./issues.schema.js";
import { generateSlug } from "../../shared/utils/generateSlug.js";
import { db } from "../../infrastructure/database/client.js";
import { issues, projects, workspaceMembers } from "../../infrastructure/database/index.js";
import { and, desc, eq } from "drizzle-orm";
import { parseUuid } from "../../shared/utils/parseUuid.js";

export const getAllIssues = async (req: Request, res: Response, next: NextFunction) => {
  const { workspaceId } = getWorkspaceMember(req);

  const filters = listIssuesQuerySchema.safeParse(req.query);

  if(!filters.success) {
    return next(new AppError(400, "Invalid Query"));
  }

  const conditions = [
    filters.data.status !== undefined
      ? eq(issues.status, filters.data.status)
      : undefined,
    filters.data.priority !== undefined
      ? eq(issues.priority, filters.data.priority)
      : undefined,
    filters.data.assigneeId !== undefined
    ? eq(issues.assigneeId, filters.data.assigneeId)
    : undefined,
    filters.data.projectId !== undefined
      ? eq(issues.projectId, filters.data.projectId)
      : undefined,
  ].filter((condition) => condition !== undefined);

  const offset = (filters.data.page - 1) * filters.data.limit;

  const issuesList = await db
  .select()
  .from(issues)
  .where(and(
    ...conditions,
    eq(issues.workspaceId, workspaceId)
  ))
  .orderBy(desc(issues.createdAt), issues.id)
  .limit(filters.data.limit)
  .offset(offset);;

  return res.status(200).json(issuesList);
}

export const getIssueById = async (req: Request, res: Response, next: NextFunction) => {
  const { workspaceId } = getWorkspaceMember(req);
  const issueId = parseUuid(req.params.issueId, "Issue ID");

  const [issue] = await db
    .select()
    .from(issues)
    .where(and(
      eq(issues.workspaceId, workspaceId),
      eq(issues.id, issueId)
    ));

  if(!issue) {
    return next(new AppError(404, "No such issue"));
  }

  return res.status(200).json({issue});
}

type DbExecutor = Pick<typeof db, "select">;

async function assertIssueReferences(
  tx: DbExecutor,
  workspaceId: string,
  refs: { projectId?: string | undefined; assigneeId?: string | null | undefined }
) {
  if (refs.assigneeId) {
    const [assignee] = await tx
      .select({ userId: workspaceMembers.userId })
      .from(workspaceMembers)
      .where(
        and(
          eq(workspaceMembers.userId, refs.assigneeId),
          eq(workspaceMembers.workspaceId, workspaceId)
        )
      )
      // Shared row lock prevents concurrent member removal from creating a stale assignee (TOCTOU)
      .for('share');

    if (!assignee) {
      throw new AppError(404, "Assignee does not exist in the Workspace");
    }
  }

  if (refs.projectId) {
    const [project] = await tx
      .select({ id: projects.id })
      .from(projects)
      .where(
        and(
          eq(projects.id, refs.projectId),
          eq(projects.workspaceId, workspaceId)
        )
      );

    if (!project) {
      throw new AppError(404, "Project does not exist in the Workspace");
    }
  }
}

export const createIssue = async (req: Request, res: Response, next: NextFunction) => {
  const { workspaceId } = getWorkspaceMember(req);
  const user = getAuthUser(req);
  
  const validation = createIssueSchema.safeParse(req.body);
  if (!validation.success) {
    return next(new AppError(400, "Invalid fields to update issue"));
  }

  const data = validation.data;

  for (let attempt = 0; attempt < 5; attempt++) {
    const slug = generateSlug(data.title);
    try {
      const issue = await db.transaction(async (tx) => {
        await assertIssueReferences(tx, workspaceId, {
          projectId: data.projectId,
          assigneeId: data.assigneeId,
        });

        const [created] = await tx
          .insert(issues)
          .values({
            projectId: data.projectId,
            workspaceId,
            title: data.title,
            description: data.description,
            creatorId: user.id,
            assigneeId: data.assigneeId,
            slug,
            priority: data.priority,
            status: data.status,
          })
          .returning();

        return created;
      });

      return res.status(201).json({ issue });
    } catch (err) {
      const code =
        (err as { code?: string; cause?: { code?: string } })?.code ??
        (err as { cause?: { code?: string } })?.cause?.code;

      if (code === "23505") continue;
      throw err;
    }
  }

  return next(new AppError(500, "Could not create issue"));
}

export const updateIssue = async (req: Request, res: Response, next: NextFunction) => {
  const { workspaceId } = getWorkspaceMember(req);
  const issueId = parseUuid(req.params.issueId, "Issue ID");

  const validation = updateIssueSchema.safeParse(req.body);
  if (!validation.success) {
    return next(new AppError(400, "Invalid fields to update issue"));
  }

  const data = validation.data;

  const updatedIssue = await db.transaction(async (tx) => {
    await assertIssueReferences(tx, workspaceId, {
      projectId: data.projectId,
      assigneeId: data.assigneeId,
    });

    const [updated] = await tx
      .update(issues)
      .set({ ...data })
      .where(and(
        eq(issues.id, issueId),
        eq(issues.workspaceId, workspaceId)
      ))
      .returning();

    return updated;
  });

  if(!updatedIssue) {
    return next(new AppError(404, "No such issue"));
  }

  return res.status(200).json({updatedIssue})
}

export const deleteIssue = async (req: Request, res: Response, next: NextFunction) => {
  const { workspaceId } = getWorkspaceMember(req);
  const issueId = parseUuid(req.params.issueId, "Issue ID");

  const [deletedIssue] = await db
    .delete(issues)
    .where(and(
      eq(issues.workspaceId, workspaceId),
      eq(issues.id, issueId)
    ))
    .returning();

  if(!deletedIssue) {
    return next(new AppError(404, "No such issue"));
  }

  return res.status(204).end();
}

export const deleteMyIssue = async (req: Request, res: Response, next: NextFunction) => {
  const { workspaceId } = getWorkspaceMember(req);
  const issueId = parseUuid(req.params.issueId, "Issue ID");
  const user = getAuthUser(req);

  const [deletedIssue] = await db
    .delete(issues)
    .where(and(
      eq(issues.workspaceId, workspaceId),
      eq(issues.id, issueId),
      eq(issues.creatorId, user.id)
    ))
    .returning();

  if(!deletedIssue) {
    return next(new AppError(404, "No such issue"));
  }

  return res.status(204).end();
}

