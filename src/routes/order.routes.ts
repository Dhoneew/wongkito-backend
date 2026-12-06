import { Router } from 'express';
import { createOrder, listOrders, updateOrderStatus } from '../controllers/order.controller.js';
import { requireSession } from '../middleware/auth.middleware.js';
import { validateBody } from '../middleware/validate.middleware.js';
import { newOrderBody, orderStatusBody } from '../validators/order.validator.js';

// /api/orders — POS checkout and the kitchen flow (cancelling is checked for Owner in the controller).
const router = Router();

router.use(requireSession);
router.get('/', listOrders);
router.post('/', validateBody(newOrderBody), createOrder);
router.patch('/:id', validateBody(orderStatusBody), updateOrderStatus);

export default router;
