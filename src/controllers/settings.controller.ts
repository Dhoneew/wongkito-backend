import type { Request, Response } from 'express';
import { validated } from '../middleware/validate.middleware.js';
import { findStoreSettings, saveStoreSettings } from '../models/settings.model.js';
import { HttpError } from '../utils/http.js';
import type { StoreSettings } from '../utils/types.js';

const loadSettings = async (): Promise<StoreSettings> => {
  const settings = await findStoreSettings();
  if (!settings) throw new HttpError(503, 'Pengaturan toko belum dibuat. Jalankan npm run init-db di folder backend.');
  return settings;
};

// GET /api/settings — any logged-in staff: receipts and the POS tax use these.
export const getSettings = async (_req: Request, res: Response) => {
  res.json({ settings: await loadSettings() });
};

// GET /api/settings/public — no login needed. Only what a customer could read on the shop sign
// (no tax rate, WiFi password or receipt texts). The login page shows it; Next.js caches it.
export const getPublicStoreInfo = async (_req: Request, res: Response) => {
  const { storeName, tagline, address, phone, openHours } = await loadSettings();
  res.json({ store: { storeName, tagline, address, phone, openHours } });
};

// PUT /api/settings (Owner) — replaces the store settings. Body checked by settingsBody.
export const updateSettings = async (_req: Request, res: Response) => {
  res.json({ settings: await saveStoreSettings(validated<StoreSettings>(res)) });
};
