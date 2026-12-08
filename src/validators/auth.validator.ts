import { normalizeLoginId, roleFromLoginId } from '../utils/access.js';
import { validateAvatarDataUrl } from '../utils/avatar.js';
import { HttpError, requirePersonName, requireString } from '../utils/http.js';
import { MAX_PASSWORD_LENGTH, validateNewPassword } from '../utils/password.js';

export interface LoginInput {
  loginId: string;
  password: string;
  rememberMe: boolean;
}

// POST /api/auth/login  { loginId, password, rememberMe }
export const loginBody = (body: Record<string, unknown>): LoginInput => {
  const loginId = normalizeLoginId(requireString(body.loginId, 'ID login', { min: 1, max: 20 }));
  const password = requireString(body.password, 'Password', { min: 1, max: MAX_PASSWORD_LENGTH, trim: false });
  const rememberMe = body.rememberMe === true;

  if (!roleFromLoginId(loginId)) {
    throw new HttpError(400, 'Format ID login tidak dikenal. Contoh: OWN-001 atau KSR-001.');
  }
  return { loginId, password, rememberMe };
};

export interface UpdateMeInput {
  name: string;
}

// PATCH /api/auth/me  { name }
export const updateMeBody = (body: Record<string, unknown>): UpdateMeInput => ({
  name: requirePersonName(body.name),
});

export interface UpdateAvatarInput {
  avatar: string | null;
}

// PATCH /api/auth/me/avatar  { avatar: "data:image/jpeg;base64,..." | null }: null removes the photo.
export const updateAvatarBody = (body: Record<string, unknown>): UpdateAvatarInput => {
  const raw = body.avatar;
  if (raw === null) return { avatar: null };
  if (typeof raw !== 'string') throw new HttpError(400, 'Foto profil tidak valid.');
  const problem = validateAvatarDataUrl(raw);
  if (problem) throw new HttpError(400, problem);
  return { avatar: raw };
};

export interface ChangePasswordInput {
  currentPassword: string;
  newPassword: string;
}

// POST /api/auth/password  { currentPassword, newPassword }: the new password must meet every password rule.
export const changePasswordBody = (body: Record<string, unknown>): ChangePasswordInput => {
  const currentPassword = requireString(body.currentPassword, 'Password saat ini', {
    min: 1,
    max: MAX_PASSWORD_LENGTH,
    trim: false,
  });
  const newPassword = requireString(body.newPassword, 'Password baru', { min: 1, max: 1000, trim: false });

  const invalid = validateNewPassword(newPassword);
  if (invalid) throw new HttpError(400, invalid);
  return { currentPassword, newPassword };
};
