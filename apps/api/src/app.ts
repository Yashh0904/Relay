import express from "express"
import cors from "cors"
import type { Request, Response } from "express";
import { FRONTEND_URL } from "./env.js";
import { errorMiddleware } from "./shared/middleware/error.middleware.js";
import { userRouter } from "./modules/users/users.route.js";
import { workspaceRouter } from "./modules/workspaces/workspaces.routes.js";
import { requireAuth } from "./shared/middleware/auth.middleware.js";
import { projectRouter } from "./modules/projects/projects.routes.js";
import { issueRouter } from "./modules/issues/issues.routes.js";

export const app = express();

const apiRouter = express.Router();

app.use(express.json());
app.use(cors({ origin: FRONTEND_URL }));

apiRouter.use('/users', requireAuth, userRouter);
apiRouter.use('/workspace', requireAuth, workspaceRouter);
apiRouter.use('/workspace/:workspaceId/projects', requireAuth, projectRouter);
apiRouter.use('/workspace/:workspaceId/issues', requireAuth, issueRouter);

apiRouter.get("/health", (req: Request, res: Response) => {
  res.status(200).json({
    status: 'OK',
    uptime: process.uptime(),
    timestamp: new Date().toISOString(),
  });
});

app.use("/api", apiRouter);

app.use(errorMiddleware);