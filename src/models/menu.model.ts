import type pg from 'pg';
import { query } from '../db.js';
import type { MenuItem } from '../utils/types.js';

// menu_items table: every SQL query for the menu lives here.

interface MenuRow {
  id: string;
  name: string;
  category: MenuItem['category'];
  price: number;
  cost_price: number;
  description: string;
  image: string;
  is_available: boolean;
  stock: number;
  popular: boolean;
}

const MENU_COLUMNS = 'id, name, category, price, cost_price, description, image, is_available, stock, popular';

const toMenuItem = (row: MenuRow): MenuItem => ({
  id: row.id,
  name: row.name,
  category: row.category,
  price: row.price,
  costPrice: row.cost_price,
  description: row.description,
  image: row.image,
  isAvailable: row.is_available,
  stock: row.stock,
  popular: row.popular,
});

// A full menu item without its id (create and edit both send every field).
export type MenuInput = Omit<MenuItem, 'id'>;

const menuValues = (input: MenuInput) => [
  input.name,
  input.category,
  input.price,
  input.costPrice,
  input.description,
  input.image,
  input.isAvailable,
  input.stock,
  input.popular ?? false,
];

export const findMenuItems = async (onlyAvailable: boolean): Promise<MenuItem[]> => {
  const { rows } = await query<MenuRow>(
    `SELECT ${MENU_COLUMNS} FROM menu_items ${onlyAvailable ? 'WHERE is_available' : ''} ORDER BY created_at, name`
  );
  return rows.map(toMenuItem);
};

export const insertMenuItem = async (input: MenuInput): Promise<MenuItem> => {
  const { rows } = await query<MenuRow>(
    `INSERT INTO menu_items (name, category, price, cost_price, description, image, is_available, stock, popular)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
     RETURNING ${MENU_COLUMNS}`,
    menuValues(input)
  );
  return toMenuItem(rows[0]);
};

// null when the id doesn't exist.
export const updateMenuItem = async (id: string, input: MenuInput): Promise<MenuItem | null> => {
  const { rows } = await query<MenuRow>(
    `UPDATE menu_items
        SET name = $2, category = $3, price = $4, cost_price = $5, description = $6, image = $7,
            is_available = $8, stock = $9, popular = $10, updated_at = now()
      WHERE id = $1
      RETURNING ${MENU_COLUMNS}`,
    [id, ...menuValues(input)]
  );
  return rows[0] ? toMenuItem(rows[0]) : null;
};

// Soft delete: the item is switched off, past orders keep their copy. false when the id doesn't exist.
export const deactivateMenuItem = async (id: string): Promise<boolean> => {
  const { rowCount } = await query('UPDATE menu_items SET is_available = false, updated_at = now() WHERE id = $1', [id]);
  return Boolean(rowCount);
};

// --- Inside the checkout / cancel transaction ---

// Takes the portions off the stock. null when the item is gone, switched off or has too few portions.
export const takeMenuPortions = async (client: pg.PoolClient, id: string, quantity: number): Promise<MenuItem | null> => {
  const { rows } = await client.query<MenuRow>(
    `UPDATE menu_items SET stock = stock - $2, updated_at = now()
      WHERE id = $1 AND is_available AND stock >= $2
      RETURNING ${MENU_COLUMNS}`,
    [id, quantity]
  );
  return rows[0] ? toMenuItem(rows[0]) : null;
};

// Why takeMenuPortions refused: the item's name, availability and portions left (null when it's gone).
export const findMenuAvailability = async (
  client: pg.PoolClient,
  id: string
): Promise<{ name: string; isAvailable: boolean; stock: number } | null> => {
  const { rows } = await client.query<{ name: string; is_available: boolean; stock: number }>(
    'SELECT name, is_available, stock FROM menu_items WHERE id = $1',
    [id]
  );
  return rows[0] ? { name: rows[0].name, isAvailable: rows[0].is_available, stock: rows[0].stock } : null;
};

// Gives portions back (a cancelled order).
export const returnMenuPortions = async (client: pg.PoolClient, id: string, quantity: number): Promise<void> => {
  await client.query('UPDATE menu_items SET stock = stock + $2, updated_at = now() WHERE id = $1', [id, quantity]);
};
