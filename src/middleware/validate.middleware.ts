import type { NextFunction, Request, Response } from 'express';
import { readBody } from '../utils/http.js';

// Data validation runs here, before the controller. A validator (see src/validators/) returns the
// cleaned input or throws HttpError(400); the error handler then answers { error: '<pesan>' } and
// the controller is never called. Behind this middleware the controller reads validated(res).

export type BodyValidator<T> = (body: Record<string, unknown>) => T;
export type QueryValidator<T> = (query: Request['query']) => T;

// Checks the JSON body, e.g. router.post('/', validateBody(menuBody), createMenu).
export const validateBody =
  <T>(validator: BodyValidator<T>) =>
  (req: Request, res: Response, next: NextFunction): void => {
    res.locals.validated = validator(readBody(req));
    next();
  };

// Checks the query string, e.g. router.get('/', validateQuery(attendanceListQuery), listAttendance).
export const validateQuery =
  <T>(validator: QueryValidator<T>) =>
  (req: Request, res: Response, next: NextFunction): void => {
    res.locals.validated = validator(req.query);
    next();
  };

// The input checked by validateBody / validateQuery on this route.
export const validated = <T>(res: Response): T => res.locals.validated as T;
