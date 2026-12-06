// Rules for profile photos. The browser shrinks the picture to a small square JPEG before sending
// it (frontend/src/lib/avatar.ts), so the photo is stored as a data URL in staff_accounts.avatar_url
// and no file storage is needed. The server never trusts the browser: it re-checks everything here.

export const MAX_AVATAR_BYTES = 120_000;

const DATA_URL = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/;

// First bytes of each real image format, so a renamed or fake file is rejected.
const hasMagicBytes = (type: string, bytes: Buffer): boolean => {
  if (type === 'jpeg') return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (type === 'png') {
    return bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  }
  // webp: "RIFF" .... "WEBP"
  return bytes.length >= 12 && bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP';
};

/** Returns an error message for an unacceptable photo, or null when it is fine to store. */
export const validateAvatarDataUrl = (value: string): string | null => {
  const match = DATA_URL.exec(value);
  if (!match) return 'Foto harus berformat JPG, PNG, atau WebP.';

  const [, type, base64] = match;
  const bytes = Buffer.from(base64, 'base64');
  if (bytes.length === 0) return 'Foto tidak valid.';
  if (bytes.length > MAX_AVATAR_BYTES) return 'Ukuran foto terlalu besar. Pilih foto lain.';
  if (!hasMagicBytes(type, bytes)) return 'Isi file bukan gambar yang valid.';
  return null;
};