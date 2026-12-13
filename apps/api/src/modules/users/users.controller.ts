import type { Request, Response } from "express";
import { getAuthUser } from "../../shared/middleware/auth.middleware.js";

export const fetchUser = (req: Request, res: Response) => {
  const user = getAuthUser(req);
  res.status(200).json({ user });
};