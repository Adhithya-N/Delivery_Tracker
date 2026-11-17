import { Router } from 'express';
import { assignDispatch } from '../controllers/dispatch.controller.js';
import { authenticate, authorize } from '../middleware/auth.js';

const router = Router();

// Dispatch operations require authentication and role-based access control (ADMIN or OPERATIONS)
router.use(authenticate);

router.post('/assign', authorize('ADMIN', 'OPERATIONS'), assignDispatch);

export default router;
