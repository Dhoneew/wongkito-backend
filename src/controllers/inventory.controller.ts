import type { Request, Response } from 'express';
import { isUniqueViolation } from '../db.js';
import { validated } from '../middleware/validate.middleware.js';
import { findAllStock, insertStockItem, type StockInput, updateStockItem } from '../models/inventory.model.js';
import { HttpError, param } from '../utils/http.js';

// Raw-material stock. Everyone logged in can read it; only the Owner changes it.

const DUPLICATE_NAME = 'Nama barang sudah ada di daftar stok.';

// GET /api/stock
export const listStock = async (_req: Request, res: Response) => {
  res.json({ stock: await findAllStock() });
};

// POST /api/stock (Owner) — body checked by stockBody.
export const createStock = async (_req: Request, res: Response) => {
  try {
    const item = await insertStockItem(validated<StockInput>(res));
    res.status(201).json({ item });
  } catch (err) {
    if (isUniqueViolation(err)) throw new HttpError(409, DUPLICATE_NAME);
    throw err;
  }
};

// PUT /api/stock/:id (Owner) — full update. A higher quantity counts as a restock (last restocked = today).
export const updateStock = async (req: Request, res: Response) => {
  try {
    const item = await updateStockItem(param(req, 'id'), validated<StockInput>(res));
    if (!item) throw new HttpError(404, 'Barang stok tidak ditemukan.');
    res.json({ item });
  } catch (err) {
    if (isUniqueViolation(err)) throw new HttpError(409, DUPLICATE_NAME);
    throw err;
  }
};
