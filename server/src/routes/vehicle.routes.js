import { Router } from 'express';
import {
  getVehicles,
  getVehicleById,
  createVehicle,
  updateVehicleStatus,
} from '../controllers/vehicle.controller.js';
import { authenticate, authorize } from '../middleware/auth.js';

const router = Router();

// All vehicle routes require authentication
router.use(authenticate);

router.get('/', getVehicles);
router.get('/:id', getVehicleById);
// Only ADMIN may create vehicle master records
router.post('/', authorize('ADMIN'), createVehicle);
router.patch('/:id/status', updateVehicleStatus);

export default router;
