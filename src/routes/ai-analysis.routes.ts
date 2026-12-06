import { Router } from 'express';
import { getAiAnalysis } from '../controllers/ai-analysis.controller.js';
import { requireOwner } from '../middleware/auth.middleware.js';

// /api/dashboard/ai-analysis — endpoint analisis khusus Owner.
const router = Router();

// Hanya Owner yang sudah login dapat mengakses analisis.
router.post('/', requireOwner(), getAiAnalysis);

export default router;
