import express from "express"
import { requireRole, requireWorkspaceMember } from "../../shared/middleware/auth.middleware.js";
import { createIssue, deleteIssue, deleteMyIssue, getAllIssues, getIssueById, updateIssue } from "./issues.controller.js";

const router = express.Router({ mergeParams: true });

router.use(requireWorkspaceMember);

router.get('/', getAllIssues);
router.get('/:issueId', getIssueById);
router.post('/', createIssue);
router.patch('/:issueId', updateIssue);
router.delete('/:issueId/me', deleteMyIssue);
router.delete('/:issueId', requireRole(["owner", "admin"]), deleteIssue);

export { router as issueRouter }