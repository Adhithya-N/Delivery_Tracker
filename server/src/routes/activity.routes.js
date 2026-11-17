import { Router } from 'express';
import { getActivities, getActivityById } from '../controllers/activity.controller.js';
import { authenticate } from '../middleware/auth.js';

const router = Router();

// Activity logs require authentication (ADMIN or OPERATIONS)
router.use(authenticate);

router.get('/', getActivities);
router.get('/:id', getActivityById);

export default router;
