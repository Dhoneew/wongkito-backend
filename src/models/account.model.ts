import { query } from '../db.js';
import { roleFromLoginId } from '../utils/access.js';
import type { AccountStatus, StaffAccount, User } from '../utils/types.js';

// staff_accounts table: Owner and kasir accounts (login, own profile, team management, sessions).

export interface AccountRow {
  login_id: string;
  name: string;
  phone: string;
  shift: string;
  status: AccountStatus;
  avatar_url: string | null;
  password_hash: string;
  failed_attempts: number;
  locked_until: Date | null;
}

export const ACCOUNT_COLUMNS = [
  'login_id',
  'name',
  'phone',
  'shift',
  'status',
  'avatar_url',
  'password_hash',
  'failed_attempts',
  'locked_until',
] as const;

const SELECT_ACCOUNT = `SELECT ${ACCOUNT_COLUMNS.join(', ')} FROM staff_accounts`;

const toStaffAccount = (row: AccountRow): StaffAccount => ({
  loginId: row.login_id,
  name: row.name,
  phone: row.phone,
  shift: row.shift,
  status: row.status,
  ...(row.avatar_url ? { avatar: row.avatar_url } : {}),
});

// The logged-in user as the frontend sees it (login, session check, own profile).
export const toUser = (row: AccountRow): User => {
  const role = roleFromLoginId(row.login_id);
  // The DB CHECK constraint guarantees a valid prefix; this guards against manual edits.
  if (!role) throw new Error(`Invalid login_id in database: ${row.login_id}`);
  return {
    loginId: row.login_id,
    name: row.name,
    role,
    shift: row.shift,
    ...(row.avatar_url ? { avatar: row.avatar_url } : {}),
  };
};

export const findAccount = async (loginId: string): Promise<AccountRow | null> => {
  const { rows } = await query<AccountRow>(`${SELECT_ACCOUNT} WHERE login_id = $1`, [loginId]);
  return rows[0] ?? null;
};

// --- Login lockout ---

// Counts a wrong password atomically and locks the account for lockoutSeconds once maxAttempts is reached.
// The count restarts once a previous lockout has expired.
export const recordFailedLogin = async (loginId: string, maxAttempts: number, lockoutSeconds: number): Promise<void> => {
  await query(
    `UPDATE staff_accounts
        SET failed_attempts = CASE WHEN locked_until IS NOT NULL THEN 1 ELSE failed_attempts + 1 END,
            locked_until = CASE
              WHEN locked_until IS NULL AND failed_attempts + 1 >= $2 THEN now() + make_interval(secs => $3)
              ELSE NULL
            END
      WHERE login_id = $1`,
    [loginId, maxAttempts, lockoutSeconds]
  );
};

export const clearFailedLogins = async (loginId: string): Promise<void> => {
  await query('UPDATE staff_accounts SET failed_attempts = 0, locked_until = NULL WHERE login_id = $1', [loginId]);
};

// --- Own profile and password ---

// null when the account no longer exists.
export const updateAccountName = async (loginId: string, name: string): Promise<User | null> => {
  const { rows } = await query<AccountRow>(
    `UPDATE staff_accounts SET name = $2, updated_at = now() WHERE login_id = $1
     RETURNING ${ACCOUNT_COLUMNS.join(', ')}`,
    [loginId, name]
  );
  return rows[0] ? toUser(rows[0]) : null;
};

// Own profile photo: a data URL already checked by updateAvatarBody, or null to remove it.
export const updateAccountAvatar = async (loginId: string, avatar: string | null): Promise<User | null> => {
  const { rows } = await query<AccountRow>(
    `UPDATE staff_accounts SET avatar_url = $2, updated_at = now() WHERE login_id = $1
     RETURNING ${ACCOUNT_COLUMNS.join(', ')}`,
    [loginId, avatar]
  );
  return rows[0] ? toUser(rows[0]) : null;
};

export const updatePasswordHash = async (loginId: string, passwordHash: string): Promise<void> => {
  await query('UPDATE staff_accounts SET password_hash = $2, updated_at = now() WHERE login_id = $1', [
    loginId,
    passwordHash,
  ]);
};

// --- Kasir accounts (managed by the Owner) ---

export interface KasirProfile {
  name: string;
  phone: string;
  shift: string;
}

export const findKasirAccounts = async (): Promise<StaffAccount[]> => {
  const { rows } = await query<AccountRow>(`${SELECT_ACCOUNT} WHERE login_id LIKE 'KSR-%' ORDER BY login_id`);
  return rows.map(toStaffAccount);
};

export const findKasirLoginIds = async (): Promise<string[]> => {
  const { rows } = await query<{ login_id: string }>(`SELECT login_id FROM staff_accounts WHERE login_id LIKE 'KSR-%'`);
  return rows.map((r) => r.login_id);
};

// Fails with unique_violation when another request took the same login ID first.
export const insertKasirAccount = async (
  loginId: string,
  profile: KasirProfile,
  passwordHash: string
): Promise<StaffAccount> => {
  const { rows } = await query<AccountRow>(
    `INSERT INTO staff_accounts (login_id, name, phone, shift, password_hash)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING ${ACCOUNT_COLUMNS.join(', ')}`,
    [loginId, profile.name, profile.phone, profile.shift, passwordHash]
  );
  return toStaffAccount(rows[0]);
};

// null when the login ID is not a kasir account.
export const updateKasirAccount = async (
  loginId: string,
  profile: KasirProfile,
  status: AccountStatus
): Promise<StaffAccount | null> => {
  const { rows } = await query<AccountRow>(
    `UPDATE staff_accounts
        SET name = $2, phone = $3, shift = $4, status = $5, updated_at = now()
      WHERE login_id = $1 AND login_id LIKE 'KSR-%'
      RETURNING ${ACCOUNT_COLUMNS.join(', ')}`,
    [loginId, profile.name, profile.phone, profile.shift, status]
  );
  return rows[0] ? toStaffAccount(rows[0]) : null;
};

// New password and a cleared lockout. false when the login ID is not a kasir account.
export const setKasirPassword = async (loginId: string, passwordHash: string): Promise<boolean> => {
  const { rowCount } = await query(
    `UPDATE staff_accounts
        SET password_hash = $2, failed_attempts = 0, locked_until = NULL, updated_at = now()
      WHERE login_id = $1 AND login_id LIKE 'KSR-%'`,
    [loginId, passwordHash]
  );
  return Boolean(rowCount);
};
