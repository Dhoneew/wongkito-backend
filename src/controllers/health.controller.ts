import type { Request, Response } from 'express';
import { testConnection } from '../db.js';

// GET / — backend check.
export const status = (_req: Request, res: Response) => {
  res.json({ message: 'Backend Warkop Wong Kito berjalan.' });
};

// GET /api/health/db — database check.
export const checkDatabase = async (_req: Request, res: Response) => {
  await testConnection();
  res.json({ message: 'Koneksi database berhasil.' });
};
