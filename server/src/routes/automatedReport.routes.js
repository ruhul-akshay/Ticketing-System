import express from 'express';
import * as controller from '../controllers/automatedReport.controller.js';
import { authenticate, authorize } from '../middleware/auth.js';

const router = express.Router();

// All routes require authentication
router.use(authenticate);

// ── Super Admin Configuration & Manual Control ──────────────────────────────
router.get('/config', authorize('superadmin', 'super admin'), controller.getReportConfig);
router.put('/config/global', authorize('superadmin', 'super admin'), controller.updateGlobalConfig);
router.put('/config/client/:clientId', authorize('superadmin', 'super admin'), controller.updateClientConfig);
router.post('/trigger', authorize('superadmin', 'super admin'), controller.triggerReport);
router.post('/history/:id/resend', authorize('superadmin', 'super admin'), controller.resendHistoryReport);

// ── Shared Endpoints (Super Admin & Client Users) ─────────────────────────────
// Super Admin can see all / filter by client; Client Users are strictly scoped to their company
router.get('/view-data', controller.getReportViewData);
router.get('/download-preview', controller.downloadReportPreview);
router.get('/history', controller.getReportHistory);
router.get('/history/:id/view-data', controller.getHistoryReportViewData);
router.get('/history/:id/download', controller.downloadHistoryReport);

export default router;
