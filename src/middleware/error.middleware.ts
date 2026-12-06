import type { NextFunction, Request, Response } from 'express';
import { HttpError } from '../utils/http.js';

// Unknown /api/* path → 404 as JSON instead of Express's HTML page.
export const notFound = (_req: Request, _res: Response, next: NextFunction): void => {
  next(new HttpError(404, 'Endpoint tidak ditemukan.'));
};

// Every error ends here and goes out as { error: '<pesan>' }: HttpError thrown by a controller,
// a validator or a middleware, broken JSON bodies, database problems and unexpected crashes.
// Express recognises an error handler by its four parameters, so _next has to stay.
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export const errorHandler = (err: unknown, _req: Request, res: Response, _next: NextFunction): void => {
  if (err instanceof HttpError) {
    res.set(err.headers).status(err.status).json({ error: err.message });
    return;
  }
  // Malformed JSON body from express.json().
  if (typeof err === 'object' && err !== null && (err as { type?: string }).type === 'entity.parse.failed') {
    res.status(400).json({ error: 'Format data tidak valid.' });
    return;
  }
  if (typeof err === 'object' && err !== null && (err as { type?: string }).type === 'entity.too.large') {
    res.status(413).json({ error: 'Data yang dikirim terlalu besar.' });
    return;
  }

  res.locals.errorName = err instanceof Error ? err.name : 'Unknown';
  if (err instanceof Error && err.message.startsWith('DATABASE_URL')) {
    res.locals.errorCode = 'DB_CONFIG';
    res.status(503).json({ error: 'Server belum terhubung ke database.' });
    return;
  }
  const code = typeof err === 'object' && err !== null ? (err as { code?: string }).code : undefined;
  if (code === 'ECONNREFUSED' || code === '28P01' || code === '3D000') {
    res.locals.errorCode = 'DB_CONNECTION';
    res.status(503).json({ error: 'Server tidak bisa terhubung ke database.' });
    return;
  }

  res.locals.errorCode = 'INTERNAL_ERROR';
  console.error(err);
  res.status(500).json({ error: 'Terjadi kesalahan di server. Coba lagi.' });
};
