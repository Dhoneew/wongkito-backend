import { Router } from 'express';
import { createStock, listStock, updateStock } from '../controllers/inventory.controller.js';
import { requireOwner, requireSession } from '../middleware/auth.middleware.js';
import { validateBody } from '../middleware/validate.middleware.js';
import { stockBody } from '../validators/inventory.validator.js';

// /api/stock — raw materials. Everyone logged in can see them; only the Owner changes them.
const router = Router();
const ownerOnly = requireOwner('Hanya Owner yang boleh mengubah stok.');

router.get('/', requireSession, listStock);
router.post('/', ownerOnly, validateBody(stockBody), createStock);
router.put('/:id', ownerOnly, validateBody(stockBody), updateStock);

export default router;
