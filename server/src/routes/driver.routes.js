import { Router } from 'express';
import {
  getDrivers,
  getDriverById,
  createDriver,
  updateDriverStatus,
} from '../controllers/driver.controller.js';
import { authenticate, authorize } from '../middleware/auth.js';

const router = Router();

// All driver routes require authentication
router.use(authenticate);

router.get('/', getDrivers);
router.get('/:id', getDriverById);
// Only ADMIN may create driver master records
router.post('/', authorize('ADMIN'), createDriver);
router.patch('/:id/status', updateDriverStatus);

export default router;
