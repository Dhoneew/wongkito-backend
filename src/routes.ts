import { Router } from 'express';
import { checkDatabase, status } from './controllers/health.controller.js';
import aiAnalysisRoutes from './routes/ai-analysis.routes.js';
import attendanceRoutes from './routes/attendance.routes.js';
import authRoutes from './routes/auth.routes.js';
import dashboardRoutes from './routes/dashboard.routes.js';
import inventoryRoutes from './routes/inventory.routes.js';
import menuRoutes from './routes/menu.routes.js';
import notificationRoutes from './routes/notification.routes.js';
import orderRoutes from './routes/order.routes.js';
import settingsRoutes from './routes/settings.routes.js';
import teamRoutes from './routes/team.routes.js';

// Every endpoint of the API in one place. The routes of each feature live in src/routes/.
const router = Router();

router.get('/', status);
router.get('/api/health/db', checkDatabase);

router.use('/api/auth', authRoutes);
router.use('/api/accounts', teamRoutes);
router.use('/api/menu', menuRoutes);
router.use('/api/stock', inventoryRoutes);
router.use('/api/orders', orderRoutes);
router.use('/api/settings', settingsRoutes);
router.use('/api/attendance', attendanceRoutes);
router.use('/api/notifications', notificationRoutes);
router.use('/api/dashboard', dashboardRoutes);
router.use('/api/dashboard/ai-analysis', aiAnalysisRoutes);

export default router;
