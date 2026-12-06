import { createHash, randomBytes } from 'node:crypto';
import type { CookieOptions, Request, Response } from 'express';
import type { AccountRow } from '../models/account.model.js';
import { deleteSession, findSessionAccount, insertSession } from '../models/session.model.js';

// Database-backed sessions: the cookie holds a random token, the database holds its SHA-256.
// Deleting rows (logout, deactivation, password reset) revokes access immediately.
// This file handles the token and the cookie; the SQL is in models/session.model.ts.

export const SESSION_COOKIE = 'wk_session';
const REMEMBER_ME_MS = 7 * 24 * 60 * 60 * 1000;
const SESSION_MS = 12 * 60 * 60 * 1000;

const hashToken = (token: string): string => createHash('sha256').update(token).digest('hex');

export interface CurrentSession {
  tokenHash: string;
  account: AccountRow;
}

const cookieOptions = (): CookieOptions => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax',
  path: '/',
});

export const createSession = async (res: Response, loginId: string, rememberMe: boolean): Promise<void> => {
  const token = randomBytes(32).toString('base64url');
  const expiresAt = new Date(Date.now() + (rememberMe ? REMEMBER_ME_MS : SESSION_MS));

  await insertSession(hashToken(token), loginId, expiresAt);

  res.cookie(SESSION_COOKIE, token, {
    ...cookieOptions(),
    // Without "Ingat saya" it's a browser-session cookie; the server still enforces the 12h expiry.
    ...(rememberMe ? { expires: expiresAt } : {}),
  });
};

const tokenFrom = (req: Request): string | undefined => {
  const token: unknown = req.cookies?.[SESSION_COOKIE];
  return typeof token === 'string' && token ? token : undefined;
};

// The logged-in, still-active account for this request, or null.
export const getCurrentSession = async (req: Request): Promise<CurrentSession | null> => {
  const token = tokenFrom(req);
  if (!token) return null;

  const tokenHash = hashToken(token);
  const account = await findSessionAccount(tokenHash);
  return account ? { tokenHash, account } : null;
};

export const destroyCurrentSession = async (req: Request, res: Response): Promise<void> => {
  const token = tokenFrom(req);
  if (token) await deleteSession(hashToken(token));
  res.clearCookie(SESSION_COOKIE, cookieOptions());
};
