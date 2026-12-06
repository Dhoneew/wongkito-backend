import { query } from '../db.js';

// Read-only queries behind the notifications (stock_items, menu_items and orders).

export interface LowStockItem {
  id: string;
  name: string;
  unit: string;
  currentStock: number;
  minStock: number;
  updatedAt: Date;
}

export interface LowPortionMenuItem {
  id: string;
  name: string;
  stock: number;
  updatedAt: Date;
}

export interface ActiveOrder {
  id: string;
  orderNumber: string;
  status: 'pending' | 'ready';
  customerName: string;
  itemsCount: number;
  createdAt: Date;
}

// Raw materials at or below their minimum, emptiest first.
export const findLowStockItems = async (): Promise<LowStockItem[]> => {
  // NUMERIC comes back from pg as a string.
  const { rows } = await query<{
    id: string;
    name: string;
    unit: string;
    current_stock: string;
    min_stock: string;
    updated_at: Date;
  }>(
    `SELECT id, name, unit, current_stock, min_stock, updated_at FROM stock_items
      WHERE current_stock <= min_stock ORDER BY current_stock / NULLIF(min_stock, 0) NULLS FIRST, name`
  );
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    unit: r.unit,
    currentStock: Number(r.current_stock),
    minStock: Number(r.min_stock),
    updatedAt: r.updated_at,
  }));
};

// Menu items still on sale with maxPortions portions or fewer left.
export const findLowPortionMenuItems = async (maxPortions: number): Promise<LowPortionMenuItem[]> => {
  const { rows } = await query<{ id: string; name: string; stock: number; updated_at: Date }>(
    `SELECT id, name, stock, updated_at FROM menu_items WHERE is_available AND stock <= $1 ORDER BY stock, name`,
    [maxPortions]
  );
  return rows.map((r) => ({ id: r.id, name: r.name, stock: r.stock, updatedAt: r.updated_at }));
};

// Orders waiting for the kitchen or ready to be picked up, from the last windowHours hours. Newest first.
export const findActiveOrders = async (windowHours: number): Promise<ActiveOrder[]> => {
  const { rows } = await query<{
    id: string;
    order_number: string;
    status: ActiveOrder['status'];
    customer_name: string;
    items_count: number;
    created_at: Date;
  }>(
    `SELECT id, order_number, status, customer_name, jsonb_array_length(items) AS items_count, created_at
       FROM orders
      WHERE status IN ('pending', 'ready') AND created_at > now() - make_interval(hours => $1)
      ORDER BY created_at DESC`,
    [windowHours]
  );
  return rows.map((r) => ({
    id: r.id,
    orderNumber: r.order_number,
    status: r.status,
    customerName: r.customer_name,
    itemsCount: r.items_count,
    createdAt: r.created_at,
  }));
};
