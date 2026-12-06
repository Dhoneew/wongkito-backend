import type { Request, Response } from 'express';
import { isUniqueViolation } from '../db.js';
import { validated } from '../middleware/validate.middleware.js';
import {
  findKasirAccounts,
  findKasirLoginIds,
  insertKasirAccount,
  setKasirPassword,
  updateKasirAccount,
} from '../models/account.model.js';
import { revokeSessions } from '../models/session.model.js';
import { generateLoginId, normalizeLoginId } from '../utils/access.js';
import { HttpError, param } from '../utils/http.js';
import { generateTempPassword, hashPassword } from '../utils/password-hash.js';
import type { KasirUpdateInput, NewKasirInput } from '../validators/team.validator.js';

// Kasir accounts, managed by the Owner (all routes sit behind requireOwner).

// GET /api/accounts
export const listKasir = async (_req: Request, res: Response) => {
  res.json({ accounts: await findKasirAccounts() });
};

// POST /api/accounts  { name, phone, shift, password } — the login ID (KSR-xxx) is assigned here.
// Body checked by createKasirBody.
export const createKasir = async (_req: Request, res: Response) => {
  const { profile, password } = validated<NewKasirInput>(res);
  const passwordHash = await hashPassword(password);

  // Two owners creating accounts at the same moment can race for the same ID; retry on conflict.
  for (let attempt = 0; attempt < 3; attempt++) {
    const loginId = generateLoginId('kasir', await findKasirLoginIds());
    try {
      const account = await insertKasirAccount(loginId, profile, passwordHash);
      res.status(201).json({ account });
      return;
    } catch (err) {
      if (!isUniqueViolation(err)) throw err;
    }
  }
  throw new Error('Gagal membuat ID login unik, coba lagi.');
};

// PATCH /api/accounts/:loginId  { name, phone, shift, status } — deactivation logs the kasir out everywhere.
// Body checked by updateKasirBody.
export const updateKasir = async (req: Request, res: Response) => {
  const loginId = normalizeLoginId(param(req, 'loginId'));
  const { profile, status } = validated<KasirUpdateInput>(res);

  const account = await updateKasirAccount(loginId, profile, status);
  if (!account) throw new HttpError(404, 'Akun kasir tidak ditemukan.');

  if (status === 'Nonaktif') await revokeSessions(loginId);
  res.json({ account });
};

// POST /api/accounts/:loginId/reset-password — temporary password, kasir is logged out everywhere.
export const resetKasirPassword = async (req: Request, res: Response) => {
  const loginId = normalizeLoginId(param(req, 'loginId'));
  const tempPassword = generateTempPassword();
  const found = await setKasirPassword(loginId, await hashPassword(tempPassword));
  if (!found) throw new HttpError(404, 'Akun kasir tidak ditemukan.');

  await revokeSessions(loginId);
  res.json({ tempPassword });
};
