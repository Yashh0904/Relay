import { randomInt } from "node:crypto";

export function generateSlug(prefix: string, length = 4) {
  const chars = "abcdefghijklmnopqrstuvwxyz0123456789";

  const slug = Array.from(
    { length },
    () => chars[randomInt(chars.length)]
  ).join("");

  const base =
  prefix
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/[\s-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 32)
    .replace(/-+$/g, "") || "item";

  return `${base}-${slug}`
}