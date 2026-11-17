import { Router } from 'express';
import healthRoutes from './health.routes.js';
import authRoutes from './auth.routes.js';
import shipmentRoutes from './shipment.routes.js';
import driverRoutes from './driver.routes.js';
import vehicleRoutes from './vehicle.routes.js';
import dispatchRoutes from './dispatch.routes.js';
import activityRoutes from './activity.routes.js';
import dashboardRoutes from './dashboard.routes.js';

const apiRouter = Router();

// Mount sub-routers
apiRouter.use('/health', healthRoutes);
apiRouter.use('/auth', authRoutes);
apiRouter.use('/shipments', shipmentRoutes);
apiRouter.use('/drivers', driverRoutes);
apiRouter.use('/vehicles', vehicleRoutes);
apiRouter.use('/dispatch', dispatchRoutes);
apiRouter.use('/activity', activityRoutes);
apiRouter.use('/dashboard', dashboardRoutes);

export default apiRouter;
