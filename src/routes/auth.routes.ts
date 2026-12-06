import { Router } from 'express';
import { changePassword, login, logout, me, updateMe } from '../controllers/auth.controller.js';
import { requireSession } from '../middleware/auth.middleware.js';
import { validateBody } from '../middleware/validate.middleware.js';
import { changePasswordBody, loginBody, updateMeBody } from '../validators/auth.validator.js';

// /api/auth
const router = Router();

router.post('/login', validateBody(loginBody), login);
router.post('/logout', logout);
router.get('/me', me);
router.patch('/me', requireSession, validateBody(updateMeBody), updateMe);
router.post('/password', requireSession, validateBody(changePasswordBody), changePassword);

export default router;
