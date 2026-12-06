import type { KasirProfile } from '../models/account.model.js';
import { HttpError, requirePersonName, requirePhone, requireStatus, requireString } from '../utils/http.js';
import { validateNewPassword } from '../utils/password.js';
import type { AccountStatus } from '../utils/types.js';

const kasirProfile = (body: Record<string, unknown>): KasirProfile => ({
  name: requirePersonName(body.name, 'Nama kasir'),
  phone: requirePhone(body.phone, 'Nomor HP'),
  shift: requireString(body.shift ?? '', 'Shift', { max: 50 }),
});

export interface NewKasirInput {
  profile: KasirProfile;
  password: string;
}

// POST /api/accounts  { name, phone, shift, password }: the password must meet every password rule.
export const createKasirBody = (body: Record<string, unknown>): NewKasirInput => {
  const profile = kasirProfile(body);
  const password = requireString(body.password, 'Password', { min: 1, max: 1000, trim: false });
  const invalid = validateNewPassword(password);
  if (invalid) throw new HttpError(400, invalid);
  return { profile, password };
};

export interface KasirUpdateInput {
  profile: KasirProfile;
  status: AccountStatus;
}

// PATCH /api/accounts/:loginId  { name, phone, shift, status }
export const updateKasirBody = (body: Record<string, unknown>): KasirUpdateInput => ({
  profile: kasirProfile(body),
  status: requireStatus(body.status),
});
