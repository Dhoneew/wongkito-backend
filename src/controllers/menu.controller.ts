import type { Request, Response } from 'express';
import { isOwner, sessionOf } from '../middleware/auth.middleware.js';
import { validated } from '../middleware/validate.middleware.js';
import { deactivateMenuItem, findMenuItems, insertMenuItem, type MenuInput, updateMenuItem } from '../models/menu.model.js';
import { HttpError, param } from '../utils/http.js';

// GET /api/menu — the Owner sees everything; kasir only what can be sold.
export const listMenu = async (_req: Request, res: Response) => {
  const onlyAvailable = !isOwner(sessionOf(res));
  res.json({ menu: await findMenuItems(onlyAvailable) });
};

// POST /api/menu (Owner) — body checked by menuBody.
export const createMenu = async (_req: Request, res: Response) => {
  const item = await insertMenuItem(validated<MenuInput>(res));
  res.status(201).json({ item });
};

// PUT /api/menu/:id (Owner) — body checked by menuBody.
export const updateMenu = async (req: Request, res: Response) => {
  const item = await updateMenuItem(param(req, 'id'), validated<MenuInput>(res));
  if (!item) throw new HttpError(404, 'Menu tidak ditemukan.');
  res.json({ item });
};

// DELETE /api/menu/:id (Owner) — soft delete: the item is switched off, past orders keep their copy.
export const deleteMenu = async (req: Request, res: Response) => {
  const found = await deactivateMenuItem(param(req, 'id'));
  if (!found) throw new HttpError(404, 'Menu tidak ditemukan.');
  res.status(204).end();
};
