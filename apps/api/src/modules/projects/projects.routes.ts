import express from "express"
import { requireRole, requireWorkspaceMember } from "../../shared/middleware/auth.middleware.js";
import { createProject, deleteProject, editProject, getAllProjects, getProjectById } from "./projects.controller.js";

const router = express.Router({ mergeParams: true });

router.use(requireWorkspaceMember);

router.get('/', getAllProjects);
router.get('/:projectId', getProjectById);
router.post('/', createProject);
router.patch('/:projectId', requireRole(["owner", "admin"]), editProject);
router.delete('/:projectId', requireRole(["owner"]), deleteProject);

export { router as projectRouter }