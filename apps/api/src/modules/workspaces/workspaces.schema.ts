import z from "zod";

export const createWorkspaceSchema = z.object({
  name: z.string().trim().min(1).max(255),
});

export const updateWorkspaceSchema = createWorkspaceSchema;

export const addWorkspaceMemberSchema = z.object({
  email: z.email(),
});

export const updateMemberRoleSchema = z.object({
  role: z.enum(["owner", "admin", "member"]),
});
