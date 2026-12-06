import { requireNumber, requirePhone, requireString } from '../utils/http.js';
import type { StoreSettings } from '../utils/types.js';

// PUT /api/settings: the full settings, replacing the old ones.
export const settingsBody = (body: Record<string, unknown>): StoreSettings => ({
  storeName: requireString(body.storeName, 'Nama toko', { min: 1, max: 100 }),
  tagline: requireString(body.tagline ?? '', 'Tagline', { max: 200 }),
  address: requireString(body.address ?? '', 'Alamat', { max: 300 }),
  phone: requirePhone(body.phone),
  taxRate: requireNumber(body.taxRate ?? 0, 'Pajak (%)', { min: 0, max: 100, integer: false }),
  serviceChargeRate: requireNumber(body.serviceChargeRate ?? 0, 'Service charge (%)', { min: 0, max: 100, integer: false }),
  receiptHeader: requireString(body.receiptHeader ?? '', 'Header nota', { max: 500, trim: false }),
  receiptFooter: requireString(body.receiptFooter ?? '', 'Footer nota', { max: 500, trim: false }),
  wifiPassword: requireString(body.wifiPassword ?? '', 'Password WiFi', { max: 100 }),
  openHours: requireString(body.openHours ?? '', 'Jam buka', { max: 100 }),
});
