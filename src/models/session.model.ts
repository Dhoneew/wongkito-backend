import { query } from '../db.js';
import { ACCOUNT_COLUMNS, type AccountRow } from './account.model.js';

// staff_sessions table. Only the SHA-256 of the cookie token is stored (see utils/session.ts).

// Housekeeping: expired sessions are dropped whenever a new one is created.
export const insertSession = async (tokenHash: string, loginId: string, expiresAt: Date): Promise<void> => {
  await query('DELETE FROM staff_sessions WHERE expires_at < now()');
  await query('INSERT INTO staff_sessions (token_hash, login_id, expires_at) VALUES ($1, $2, $3)', [
    tokenHash,
    loginId,
    expiresAt,
  ]);
};

// The account of an unexpired session, or null (also null once the account is deactivated).
export const findSessionAccount = async (tokenHash: string): Promise<AccountRow | null> => {
  const { rows } = await query<AccountRow>(
    `SELECT ${ACCOUNT_COLUMNS.map((c) => `a.${c}`).join(', ')}
       FROM staff_sessions s
       JOIN staff_accounts a ON a.login_id = s.login_id
      WHERE s.token_hash = $1 AND s.expires_at > now() AND a.status = 'Aktif'`,
    [tokenHash]
  );
  return rows[0] ?? null;
};

export const deleteSession = async (tokenHash: string): Promise<void> => {
  await query('DELETE FROM staff_sessions WHERE token_hash = $1', [tokenHash]);
};

// Logs the account out everywhere, except the session given (the device that asked for it).
export const revokeSessions = async (loginId: string, exceptTokenHash?: string): Promise<void> => {
  await query('DELETE FROM staff_sessions WHERE login_id = $1 AND token_hash IS DISTINCT FROM $2', [
    loginId,
    exceptTokenHash ?? null,
  ]);
};
