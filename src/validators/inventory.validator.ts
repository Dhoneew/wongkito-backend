import type { StockInput } from '../models/inventory.model.js';
import { requireNumber, requireString } from '../utils/http.js';

// Stock quantities may have decimals (e.g. 2.5 kg).
const QTY = { min: 0, max: 1_000_000, integer: false };

// POST /api/stock and PUT /api/stock/:id: create and edit both send every field.
export const stockBody = (body: Record<string, unknown>): StockInput => ({
  name: requireString(body.name, 'Nama barang', { min: 1, max: 100 }),
  category: requireString(body.category ?? '', 'Kategori', { max: 50 }),
  unit: requireString(body.unit, 'Satuan', { min: 1, max: 30 }),
  currentStock: requireNumber(body.currentStock, 'Jumlah stok', QTY),
  minStock: requireNumber(body.minStock ?? 0, 'Batas minimum', QTY),
  costPerUnit: requireNumber(body.costPerUnit ?? 0, 'Harga per satuan'),
  supplier: requireString(body.supplier ?? '', 'Supplier', { max: 100 }),
});
