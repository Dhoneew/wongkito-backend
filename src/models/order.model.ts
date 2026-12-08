import type pg from 'pg';
import { query } from '../db.js';
import type { CartItem, Order, OrderStatus, OrderType, PaymentMethod } from '../utils/types.js';

// orders table. Each order keeps a copy of the menu items as they were sold (items JSONB).

interface OrderRow {
  id: string;
  order_number: string;
  customer_name: string;
  table_number: string | null;
  order_type: OrderType;
  items: CartItem[];
  subtotal: number;
  tax: number;
  discount: number;
  total: number;
  payment_method: PaymentMethod;
  payment_status: 'paid' | 'unpaid';
  amount_paid: number;
  change_amount: number;
  status: OrderStatus;
  notes: string;
  cashier_name: string;
  created_at: Date;
}

const COLUMNS = `id, order_number, customer_name, table_number, order_type, items, subtotal, tax, discount, total,
  payment_method, payment_status, amount_paid, change_amount, status, notes, cashier_name, created_at`;

const toOrder = (row: OrderRow): Order => ({
  id: row.id,
  orderNumber: row.order_number,
  customerName: row.customer_name,
  ...(row.table_number ? { tableNumber: row.table_number } : {}),
  orderType: row.order_type,
  items: row.items,
  subtotal: row.subtotal,
  tax: row.tax,
  discount: row.discount,
  total: row.total,
  paymentMethod: row.payment_method,
  paymentStatus: row.payment_status,
  amountPaid: row.amount_paid,
  change: row.change_amount,
  status: row.status,
  createdAt: row.created_at.toISOString(),
  cashierName: row.cashier_name,
  ...(row.notes ? { notes: row.notes } : {}),
});

// Newest first.
export const findRecentOrders = async (limit: number): Promise<Order[]> => {
  const { rows } = await query<OrderRow>(`SELECT ${COLUMNS} FROM orders ORDER BY created_at DESC LIMIT $1`, [limit]);
  return rows.map(toOrder);
};

// --- History (the Riwayat page) ---

// Finished orders whose number or customer name contains the search ($1, an ILIKE pattern).
const HISTORY_WHERE = `status IN ('completed', 'cancelled') AND (order_number ILIKE $1 OR customer_name ILIKE $1)`;

// Escapes LIKE wildcards so a typed "%" or "_" is searched literally.
const historyPattern = (search: string): string => `%${search.replace(/[\\%_]/g, '\\$&')}%`;

export interface OrderHistorySummary {
  totalCount: number;
  completedCount: number;
  completedRevenue: number;
}

// How many finished orders match the search, and the count and revenue of the completed ones among them.
export const summarizeOrderHistory = async (search: string): Promise<OrderHistorySummary> => {
  const { rows } = await query<{ total_count: string; completed_count: string; completed_revenue: string }>(
    `SELECT count(*) AS total_count,
            count(*) FILTER (WHERE status = 'completed') AS completed_count,
            COALESCE(sum(total) FILTER (WHERE status = 'completed'), 0) AS completed_revenue
       FROM orders WHERE ${HISTORY_WHERE}`,
    [historyPattern(search)]
  );
  return {
    totalCount: Number(rows[0]?.total_count ?? 0),
    completedCount: Number(rows[0]?.completed_count ?? 0),
    completedRevenue: Number(rows[0]?.completed_revenue ?? 0),
  };
};

// One page of the matching finished orders, newest first.
export const findOrderHistoryPage = async (search: string, limit: number, offset: number): Promise<Order[]> => {
  const { rows } = await query<OrderRow>(
    `SELECT ${COLUMNS} FROM orders WHERE ${HISTORY_WHERE} ORDER BY created_at DESC, id LIMIT $2 OFFSET $3`,
    [historyPattern(search), limit, offset]
  );
  return rows.map(toOrder);
};

// --- Checkout (one transaction) ---

// Serialises order-number generation so two tills can't get the same number (held until COMMIT).
export const lockOrderNumbers = async (client: pg.PoolClient): Promise<void> => {
  await client.query(`SELECT pg_advisory_xact_lock(hashtext('wongkito_order_number'))`);
};

// Next number of the day in Jakarta time, e.g. WK-20261206-004.
export const nextOrderNumber = async (client: pg.PoolClient): Promise<string> => {
  const { rows } = await client.query<{ prefix: string; next: number }>(
    `SELECT p.prefix, count(o.id)::int + 1 AS next
       FROM (SELECT 'WK-' || to_char(now() AT TIME ZONE 'Asia/Jakarta', 'YYYYMMDD') || '-' AS prefix) p
       LEFT JOIN orders o ON o.order_number LIKE p.prefix || '%'
      GROUP BY p.prefix`
  );
  return rows[0].prefix + String(rows[0].next).padStart(3, '0');
};

// A paid order, with every amount already computed by the controller.
export interface NewOrder {
  orderNumber: string;
  customerName: string;
  tableNumber: string | null;
  orderType: OrderType;
  items: CartItem[];
  subtotal: number;
  tax: number;
  discount: number;
  total: number;
  paymentMethod: PaymentMethod;
  amountPaid: number;
  change: number;
  notes: string;
  cashierLoginId: string;
  cashierName: string;
}

export const insertOrder = async (client: pg.PoolClient, order: NewOrder): Promise<Order> => {
  const { rows } = await client.query<OrderRow>(
    `INSERT INTO orders (order_number, customer_name, table_number, order_type, items, subtotal, tax, discount, total,
                         payment_method, payment_status, amount_paid, change_amount, notes, cashier_login_id, cashier_name)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'paid', $11, $12, $13, $14, $15)
     RETURNING ${COLUMNS}`,
    [
      order.orderNumber,
      order.customerName,
      order.tableNumber,
      order.orderType,
      JSON.stringify(order.items),
      order.subtotal,
      order.tax,
      order.discount,
      order.total,
      order.paymentMethod,
      order.amountPaid,
      order.change,
      order.notes,
      order.cashierLoginId,
      order.cashierName,
    ]
  );
  return toOrder(rows[0]);
};

// --- Status change (one transaction) ---

// Locks the order until COMMIT. null when the id doesn't exist.
export const lockOrder = async (
  client: pg.PoolClient,
  id: string
): Promise<{ status: OrderStatus; items: CartItem[] } | null> => {
  const { rows } = await client.query<{ status: OrderStatus; items: CartItem[] }>(
    'SELECT status, items FROM orders WHERE id = $1 FOR UPDATE',
    [id]
  );
  return rows[0] ?? null;
};

export const setOrderStatus = async (client: pg.PoolClient, id: string, status: OrderStatus): Promise<Order> => {
  const { rows } = await client.query<OrderRow>(
    `UPDATE orders SET status = $2, updated_at = now() WHERE id = $1 RETURNING ${COLUMNS}`,
    [id, status]
  );
  return toOrder(rows[0]);
};
