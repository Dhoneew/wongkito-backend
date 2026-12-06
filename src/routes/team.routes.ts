import { Router } from 'express';
import { createKasir, listKasir, resetKasirPassword, updateKasir } from '../controllers/team.controller.js';
import { requireOwner } from '../middleware/auth.middleware.js';
import { validateBody } from '../middleware/validate.middleware.js';
import { createKasirBody, updateKasirBody } from '../validators/team.validator.js';

// /api/accounts — kasir accounts, Owner only.
const router = Router();

router.use(requireOwner('Hanya Owner yang boleh mengelola akun.'));
router.get('/', listKasir);
router.post('/', validateBody(createKasirBody), createKasir);
router.patch('/:loginId', validateBody(updateKasirBody), updateKasir);
router.post('/:loginId/reset-password', resetKasirPassword);

export default router;
