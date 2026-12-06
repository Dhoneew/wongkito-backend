import { query } from '../db.js';
import type { StockItem } from '../utils/types.js';

// stock_items table: raw-material stock.

interface StockRow {
  id: string;
  name: string;
  category: string;
  unit: string;
  // NUMERIC comes back from pg as a string.
  current_stock: string;
  min_stock: string;
  cost_per_unit: number;
  supplier: string;
  last_restocked: string | null;
}

const COLUMNS =
  "id, name, category, unit, current_stock, min_stock, cost_per_unit, supplier, to_char(last_restocked, 'YYYY-MM-DD') AS last_restocked";

const toStockItem = (row: StockRow): StockItem => ({
  id: row.id,
  name: row.name,
  category: row.category,
  unit: row.unit,
  currentStock: Number(row.current_stock),
  minStock: Number(row.min_stock),
  costPerUnit: row.cost_per_unit,
  supplier: row.supplier,
  lastRestocked: row.last_restocked ?? '',
});

// What the Owner sends when adding or editing a stock item.
export type StockInput = Omit<StockItem, 'id' | 'lastRestocked'>;

export const findAllStock = async (): Promise<StockItem[]> => {
  const { rows } = await query<StockRow>(`SELECT ${COLUMNS} FROM stock_items ORDER BY name`);
  return rows.map(toStockItem);
};

// New item, restocked today. A name that already exists fails with unique_violation.
export const insertStockItem = async (input: StockInput): Promise<StockItem> => {
  const { rows } = await query<StockRow>(
    `INSERT INTO stock_items (name, category, unit, current_stock, min_stock, cost_per_unit, supplier, last_restocked)
     VALUES ($1, $2, $3, $4, $5, $6, $7, CURRENT_DATE)
     RETURNING ${COLUMNS}`,
    [input.name, input.category, input.unit, input.currentStock, input.minStock, input.costPerUnit, input.supplier]
  );
  return toStockItem(rows[0]);
};

// Full update; a higher quantity counts as a restock (last_restocked = today). null when the id doesn't exist.
export const updateStockItem = async (id: string, input: StockInput): Promise<StockItem | null> => {
  const { rows } = await query<StockRow>(
    `UPDATE stock_items
        SET name = $2, category = $3, unit = $4, min_stock = $6, cost_per_unit = $7, supplier = $8,
            last_restocked = CASE WHEN $5 > current_stock THEN CURRENT_DATE ELSE last_restocked END,
            current_stock = $5, updated_at = now()
      WHERE id = $1
      RETURNING ${COLUMNS}`,
    [id, input.name, input.category, input.unit, input.currentStock, input.minStock, input.costPerUnit, input.supplier]
  );
  return rows[0] ? toStockItem(rows[0]) : null;
};
