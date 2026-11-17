import { Router } from 'express';
import { getDashboardSummary } from '../controllers/dashboard.controller.js';
import { authenticate } from '../middleware/auth.js';
import { dashboardCacheMiddleware } from '../middleware/cache.js';

const router = Router();

// Dashboard summary requires authentication (ADMIN or OPERATIONS)
router.use(authenticate);

// Cache middleware runs after authentication; fails open to getDashboardSummary
router.get('/summary', dashboardCacheMiddleware, getDashboardSummary);

export default router;
