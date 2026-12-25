import express from "express"
import { addWorkspaceMember, createWorkspace, deleteWorkspace, editWorkspace, getAllWorkspaceMembers, getAllWorkspaces, getWorkspaceById, leaveWorkspace, removeWorkspaceMember, updateMemberRole } from "./workspaces.controller.js";
import { requireRole, requireWorkspaceMember } from "../../shared/middleware/auth.middleware.js";

const router = express.Router();

router.get('/', getAllWorkspaces);
router.get('/:workspaceId', requireWorkspaceMember, getWorkspaceById);
router.post('/', createWorkspace);
router.patch('/:workspaceId', requireRole(["owner", "admin"]), editWorkspace);
router.delete('/:workspaceId', requireRole(["owner"]), deleteWorkspace);

router.get('/:workspaceId/members', requireWorkspaceMember, getAllWorkspaceMembers);
router.post('/:workspaceId/members', requireRole(['admin', 'owner']), addWorkspaceMember);
router.patch('/:workspaceId/members/:userId', requireRole(['owner']), updateMemberRole);
// Must precede /:userId or Express matches 'me' as a userId param
router.delete('/:workspaceId/members/me', requireWorkspaceMember, leaveWorkspace);
router.delete('/:workspaceId/members/:userId', requireRole(['owner']), removeWorkspaceMember);

export { router as workspaceRouter }