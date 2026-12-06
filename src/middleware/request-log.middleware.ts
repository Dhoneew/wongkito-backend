import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { logError, logInfo, logWarn } from '../utils/logger.js';

// Request ID + one structured log line per API request (see docs/LOGGING.md).
export const requestLog = (req: Request, res: Response, next: NextFunction): void => {
  const requestId = randomUUID();
  const startTime = Date.now();
  res.setHeader('X-Request-Id', requestId);
  res.setHeader('Cache-Control', 'no-store');

  res.on('finish', () => {
    const meta = {
      requestId,
      method: req.method,
      pathname: req.originalUrl.split('?')[0],
      status: res.statusCode,
      durationMs: Date.now() - startTime,
      userId: res.locals.session?.account.login_id ?? null,
    };
    if (res.statusCode >= 500) logError('Unexpected server error', { ...meta, errorCode: res.locals.errorCode, errorName: res.locals.errorName });
    else if (res.statusCode >= 400) logWarn('HTTP error', { ...meta, errorCode: `HTTP_${res.statusCode}`, errorName: 'HttpError' });
    else logInfo('Request completed', meta);
  });
  next();
};
