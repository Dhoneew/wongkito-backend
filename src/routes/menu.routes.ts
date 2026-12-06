import { Router } from 'express';
import { createMenu, deleteMenu, listMenu, updateMenu } from '../controllers/menu.controller.js';
import { requireOwner, requireSession } from '../middleware/auth.middleware.js';
import { validateBody } from '../middleware/validate.middleware.js';
import { menuBody } from '../validators/menu.validator.js';

// /api/menu — every logged-in staff reads it (the POS needs it); only the Owner changes it.
const router = Router();
const ownerOnly = requireOwner('Hanya Owner yang boleh mengubah menu.');

router.get('/', requireSession, listMenu);
router.post('/', ownerOnly, validateBody(menuBody), createMenu);
router.put('/:id', ownerOnly, validateBody(menuBody), updateMenu);
router.delete('/:id', ownerOnly, deleteMenu);

export default router;
