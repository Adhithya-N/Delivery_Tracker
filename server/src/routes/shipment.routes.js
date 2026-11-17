import { Router } from 'express';
import {
  getShipments,
  getShipmentById,
  createShipment,
  updateShipmentStatus,
} from '../controllers/shipment.controller.js';
import { authenticate, authorize } from '../middleware/auth.js';

const router = Router();

// All shipment operations require authentication and explicit RBAC (ADMIN or OPERATIONS)
router.use(authenticate);

router.get('/', authorize('ADMIN', 'OPERATIONS'), getShipments);
router.get('/:id', authorize('ADMIN', 'OPERATIONS'), getShipmentById);
router.post('/', authorize('ADMIN', 'OPERATIONS'), createShipment);
router.patch('/:id/status', authorize('ADMIN', 'OPERATIONS'), updateShipmentStatus);

export default router;
