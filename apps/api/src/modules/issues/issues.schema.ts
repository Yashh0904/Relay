import z from "zod";

export const createIssueSchema = z.object({
  projectId: z.uuid(),
  assigneeId: z.uuid().nullable(),
  title: z.string().min(1).max(255),
  description: z.string().min(1),
  status: z.enum(["todo", "in_progress", "done"]).optional(),
  priority: z.enum(["low", "medium", "high", "urgent", "none"]).optional(),
});

export const updateIssueSchema = createIssueSchema
  .partial()
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field must be provided",
  });

export const listIssuesQuerySchema = z.object({
  projectId: z.uuid().optional(),
  status: z.enum(["todo", "in_progress", "done"]).optional(),
  priority: z.enum(["low", "medium", "high", "urgent", "none"]).optional(),
  assigneeId: z.uuid().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10),
});
