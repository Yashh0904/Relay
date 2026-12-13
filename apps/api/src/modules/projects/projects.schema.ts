import z from "zod";

export const Project = z.object({
  name: z.string().trim().min(1).max(255),
});