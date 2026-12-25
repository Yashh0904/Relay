import type { Request, Response, NextFunction } from "express";
import { AppError } from "./error.middleware.js";
import { CLERK_SECRET_KEY, FRONTEND_URL } from "../../env.js";
import { verifyToken } from "@clerk/backend";
import { db } from "../../infrastructure/database/client.js";
import { users, workspaceMembers } from "../../infrastructure/database/index.js";
import { and, eq } from "drizzle-orm";
import { clerkClient } from "../../infrastructure/auth/clerk.js";
import { parseUuid } from "../utils/parseUuid.js";
import type { User, WorkspaceMemberContext, WorkspaceRole } from "../types/express.js";

export function getAuthUser(req: Request): User {
  if (!req.user) {
    throw new AppError(401, "Unauthorized");
  }
  return req.user;
}

export function getWorkspaceMember(req: Request): WorkspaceMemberContext {
  if (!req.workspaceMember) {
    throw new AppError(500, "Workspace membership context missing");
  }
  return req.workspaceMember;
}

async function resolveWorkspaceMember(req: Request): Promise<WorkspaceMemberContext> {
  if (req.workspaceMember) {
    return req.workspaceMember;
  }

  const user = getAuthUser(req);
  const workspaceId = parseUuid(req.params.workspaceId, "workspace ID");

  const [membership] = await db
    .select({ role: workspaceMembers.role })
    .from(workspaceMembers)
    .where(
      and(
        eq(workspaceMembers.userId, user.id),
        eq(workspaceMembers.workspaceId, workspaceId)
      )
    );

  // Return 404 (not 403) so non-members cannot probe whether a workspace ID exists
  if (!membership) {
    throw new AppError(404, "No such workspace");
  }

  const member: WorkspaceMemberContext = { workspaceId, role: membership.role };
  req.workspaceMember = member;
  return member;
}

export const requireWorkspaceMember = async (
  req: Request,
  _res: Response,
  next: NextFunction
) => {
  await resolveWorkspaceMember(req);
  next();
};

export const requireAuth = async (req: Request, _res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;
  const token = authHeader?.startsWith("Bearer ") ? authHeader.slice(7).trim() : undefined;

  if (!token) {
    return next(new AppError(401, "Unauthorized"));
  }

  let payload;
  try {
    payload = await verifyToken(token, {
      secretKey: CLERK_SECRET_KEY,
      authorizedParties: [FRONTEND_URL],
    });
  } catch {
    return next(new AppError(401, "Token not verified"));
  }

  const clerkUserId = payload.sub;

  let [user] = await db
    .select({ id: users.id, email: users.email, name: users.name, avatarUrl: users.avatarUrl })
    .from(users)
    .where(eq(users.clerkUserId, clerkUserId));

  if (!user) {
    const clerkUser = await clerkClient.users.getUser(clerkUserId);

    const email = clerkUser.primaryEmailAddress?.emailAddress ?? clerkUser.emailAddresses[0]?.emailAddress;
    if (!email) return next(new AppError(400, "Email is required"));

    const name = [clerkUser.firstName, clerkUser.lastName].filter(Boolean).join(" ") || null;
    const avatarUrl = clerkUser.imageUrl;

    [user] = await db
      .insert(users)
      .values({
        clerkUserId,
        email,
        name,
        avatarUrl,
      })
      // DO UPDATE (not DO NOTHING) so concurrent first-login requests still return the row
      .onConflictDoUpdate({
        target: users.clerkUserId,
        set: { email, name, avatarUrl },
      })
      .returning({ id: users.id, email: users.email, name: users.name, avatarUrl: users.avatarUrl });
  }

  if (!user) {
    return next(new AppError(401, "No such user"));
  }

  req.user = user;
  next();
};

export const requireRole = (roles: WorkspaceRole[]) => {
  return async (req: Request, _res: Response, next: NextFunction) => {
    const member = await resolveWorkspaceMember(req);

    if (!roles.includes(member.role)) {
      return next(new AppError(403, "Forbidden"));
    }

    next();
  };
};
