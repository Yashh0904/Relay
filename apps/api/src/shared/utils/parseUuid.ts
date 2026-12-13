import z from "zod";
import { AppError } from "../middleware/error.middleware.js";

const uuidSchema = z.uuid();

export function parseUuid(value: unknown, label = "ID"): string {
  const result = uuidSchema.safeParse(value);
  if (!result.success) {
    throw new AppError(400, `Invalid ${label}`);
  }
  return result.data;
}
