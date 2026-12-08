import type { Request, Response } from 'express';
import { sessionOf } from '../middleware/auth.middleware.js';
import { validated } from '../middleware/validate.middleware.js';
import {
  type AccountRow,
  clearFailedLogins,
  findAccount,
  recordFailedLogin,
  toUser,
  updateAccountAvatar,
  updateAccountName,
  updatePasswordHash,
} from '../models/account.model.js';
import { revokeSessions } from '../models/session.model.js';
import { HttpError } from '../utils/http.js';
import { getDummyHash, hashPassword, verifyPassword } from '../utils/password-hash.js';
import { consumeRateLimit } from '../utils/rate-limit.js';
import { createSession, destroyCurrentSession, getCurrentSession } from '../utils/session.js';
import type {
  ChangePasswordInput,
  LoginInput,
  UpdateAvatarInput,
  UpdateMeInput,
} from '../validators/auth.validator.js';

const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_SECONDS = 60;
const LOGIN_IP_LIMIT = 30;
const LOGIN_IP_WINDOW_MS = 10 * 60 * 1000;

type LoginResult =
  | { ok: true; account: AccountRow }
  | { ok: false; reason: 'invalid' | 'inactive' }
  | { ok: false; reason: 'locked'; retryAfterSeconds: number };

const attemptLogin = async (loginId: string, password: string): Promise<LoginResult> => {
  const account = await findAccount(loginId);
  if (!account) {
    // Spend the same time as a real check so timing doesn't reveal which IDs exist.
    await verifyPassword(password, await getDummyHash());
    return { ok: false, reason: 'invalid' };
  }

  if (account.locked_until && account.locked_until.getTime() > Date.now()) {
    return {
      ok: false,
      reason: 'locked',
      retryAfterSeconds: Math.ceil((account.locked_until.getTime() - Date.now()) / 1000),
    };
  }

  if (!(await verifyPassword(password, account.password_hash))) {
    await recordFailedLogin(loginId, MAX_FAILED_ATTEMPTS, LOCKOUT_SECONDS);
    return { ok: false, reason: 'invalid' };
  }

  // Only reveal "inactive" after the correct password, so it can't be used to probe accounts.
  if (account.status !== 'Aktif') return { ok: false, reason: 'inactive' };

  await clearFailedLogins(loginId);
  return { ok: true, account };
};

// POST /api/auth/login  { loginId, password, rememberMe } — body checked by loginBody.
export const login = async (req: Request, res: Response) => {
  const limit = consumeRateLimit(`login:${req.ip ?? 'unknown'}`, LOGIN_IP_LIMIT, LOGIN_IP_WINDOW_MS);
  if (!limit.allowed) {
    throw new HttpError(429, `Terlalu banyak percobaan login. Coba lagi dalam ${limit.retryAfterSeconds} detik.`, {
      'Retry-After': String(limit.retryAfterSeconds),
    });
  }

  const { loginId, password, rememberMe } = validated<LoginInput>(res);
  const result = await attemptLogin(loginId, password);
  if (!result.ok) {
    switch (result.reason) {
      case 'locked':
        throw new HttpError(423, `Terlalu banyak percobaan gagal. Coba lagi dalam ${result.retryAfterSeconds} detik.`, {
          'Retry-After': String(result.retryAfterSeconds),
        });
      case 'inactive':
        throw new HttpError(403, 'Akun ini sedang dinonaktifkan. Hubungi Owner.');
      default:
        throw new HttpError(401, 'ID login atau password salah.');
    }
  }

  await createSession(res, result.account.login_id, rememberMe);
  res.json({ user: toUser(result.account) });
};

// POST /api/auth/logout
export const logout = async (req: Request, res: Response) => {
  await destroyCurrentSession(req, res);
  res.status(204).end();
};

// GET /api/auth/me — current user, or { user: null } when not logged in (not an error for the login screen).
export const me = async (req: Request, res: Response) => {
  const session = await getCurrentSession(req);
  if (session) res.locals.session = session;
  res.json({ user: session ? toUser(session.account) : null });
};

// PATCH /api/auth/me  { name } — update own display name. Body checked by updateMeBody.
export const updateMe = async (_req: Request, res: Response) => {
  const { account } = sessionOf(res);
  const user = await updateAccountName(account.login_id, validated<UpdateMeInput>(res).name);
  if (!user) throw new HttpError(404, 'Akun tidak ditemukan.');
  res.json({ user });
};

// PATCH /api/auth/me/avatar  { avatar: "data:image/jpeg;base64,..." | null } — set or remove own profile photo.
// Body checked by updateAvatarBody.
export const updateMyAvatar = async (_req: Request, res: Response) => {
  const { account } = sessionOf(res);
  const user = await updateAccountAvatar(account.login_id, validated<UpdateAvatarInput>(res).avatar);
  if (!user) throw new HttpError(404, 'Akun tidak ditemukan.');
  res.json({ user });
};

// POST /api/auth/password  { currentPassword, newPassword } — body checked by changePasswordBody.
// Other devices are logged out; this one stays signed in.
export const changePassword = async (_req: Request, res: Response) => {
  const session = sessionOf(res);
  // Stops a hijacked session from brute-forcing the current password.
  const limit = consumeRateLimit(`password:${session.account.login_id}`, 10, 10 * 60 * 1000);
  if (!limit.allowed) {
    throw new HttpError(429, `Terlalu banyak percobaan. Coba lagi dalam ${limit.retryAfterSeconds} detik.`);
  }

  const { currentPassword, newPassword } = validated<ChangePasswordInput>(res);
  if (!(await verifyPassword(currentPassword, session.account.password_hash))) {
    throw new HttpError(400, 'Password saat ini salah.');
  }

  await updatePasswordHash(session.account.login_id, await hashPassword(newPassword));
  await revokeSessions(session.account.login_id, session.tokenHash);
  res.status(204).end();
};
