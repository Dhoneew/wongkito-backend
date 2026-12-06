import type { NextFunction, Request, Response } from 'express';
import { HttpError } from '../utils/http.js';

// CSRF defence on top of SameSite=Lax cookies: browsers always send Origin on cross-site writes.
// Reads always pass; a write must come from one of the frontend URLs or from this same host.
export const csrfGuard =
  (allowedOrigins: readonly string[]) =>
  (req: Request, _res: Response, next: NextFunction): void => {
    if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') return next();
    const origin = req.get('origin');
    if (!origin || allowedOrigins.includes(origin)) return next();
    try {
      const host = req.get('x-forwarded-host') ?? req.get('host');
      if (new URL(origin).host === host) return next();
    } catch {
      // Malformed Origin header → rejected below.
    }
    next(new HttpError(403, 'Permintaan ditolak.'));
  };
