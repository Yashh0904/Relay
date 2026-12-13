import express from "express"
import { createWorkspace, deleteWorkspace, editWorkspace, getAllWorkspaces, getWorkspaceById } from "./workspaces.controller.js";
import { requireRole, requireWorkspaceMember } from "../../shared/middleware/auth.middleware.js";

const router = express.Router();

router.get('/', getAllWorkspaces);
router.get('/:workspaceId', requireWorkspaceMember, getWorkspaceById);
router.post('/', createWorkspace);
router.patch('/:workspaceId', requireRole(["owner", "admin"]), editWorkspace);
router.delete('/:workspaceId', requireRole(["owner"]), deleteWorkspace);

export { router as workspaceRouter }