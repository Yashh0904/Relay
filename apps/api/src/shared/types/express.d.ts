export type WorkspaceRole = "owner" | "admin" | "member";

export interface User {
  id: string;
  email: string;
  name: string | null;
  avatarUrl: string | null;
}

export interface WorkspaceMemberContext {
  workspaceId: string;
  role: WorkspaceRole;
}

declare global {
  namespace Express {
    interface Request {
      user?: User;
      workspaceMember?: WorkspaceMemberContext;
    }
  }
}