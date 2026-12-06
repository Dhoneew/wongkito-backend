import type { MenuInput } from '../models/menu.model.js';
import { requireBoolean, requireNumber, requireOneOf, requireString } from '../utils/http.js';

const MENU_CATEGORIES = ['kopi', 'non-kopi', 'makanan', 'cemilan', 'signature'] as const;

// POST /api/menu and PUT /api/menu/:id: create and edit both send every field.
export const menuBody = (body: Record<string, unknown>): MenuInput => ({
  name: requireString(body.name, 'Nama menu', { min: 1, max: 100 }),
  category: requireOneOf(body.category, MENU_CATEGORIES, 'Kategori'),
  price: requireNumber(body.price, 'Harga jual'),
  costPrice: requireNumber(body.costPrice ?? 0, 'Harga modal'),
  description: requireString(body.description ?? '', 'Deskripsi', { max: 500 }),
  image: requireString(body.image ?? '', 'URL gambar', { max: 1000 }),
  isAvailable: requireBoolean(body.isAvailable ?? true, 'Status tersedia'),
  stock: requireNumber(body.stock ?? 0, 'Stok porsi'),
  popular: requireBoolean(body.popular ?? false, 'Status populer'),
});
