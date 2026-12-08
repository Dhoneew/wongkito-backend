import { query } from '../db.js';

// Read-only queries behind the AI analysis (orders and menu_items; raw materials come from
// inventory.model). A period is the last `days` completed calendar days in Asia/Jakarta: today is
// still running, so it's left out. Only paid, non-cancelled orders count.

const TIME_ZONE = 'Asia/Jakarta';

// NUMERIC (and SUM over it) comes back from pg as a string.
type NumericValue = number | string;
const toNumber = (value: NumericValue): number => Number(value);

export interface DailySales {
  date: string;
  transactionCount: number;
  quantitySold: number;
  revenue: number;
  estimatedGrossProfit: number;
}

// One row per day of the period, oldest first; a day without sales is all zeros.
export const findDailySales = async (days: number): Promise<DailySales[]> => {
  const { rows } = await query<{
    date: string;
    transaction_count: number;
    quantity_sold: NumericValue;
    revenue: NumericValue;
    estimated_gross_profit: NumericValue;
  }>(
    `WITH bounds AS (
       SELECT
         (now() AT TIME ZONE '${TIME_ZONE}')::date AS today,
         ((now() AT TIME ZONE '${TIME_ZONE}')::date - $1::integer) AS start_date
     ),
     calendar AS (
       SELECT (bounds.today - day_offset)::date AS sale_date
       FROM bounds
       CROSS JOIN generate_series($1::integer, 1, -1) AS offsets(day_offset)
     ),
     eligible_orders AS (
       SELECT
         o.id,
         o.items,
         o.total,
         o.discount,
         (o.created_at AT TIME ZONE '${TIME_ZONE}')::date AS sale_date
       FROM orders AS o
       CROSS JOIN bounds
       WHERE o.payment_status = 'paid'
         AND o.status <> 'cancelled'
         AND (o.created_at AT TIME ZONE '${TIME_ZONE}')::date >= bounds.start_date
         AND (o.created_at AT TIME ZONE '${TIME_ZONE}')::date < bounds.today
     ),
     daily AS (
       SELECT
         eligible_orders.sale_date,
         COUNT(*)::int AS transaction_count,
         COALESCE(SUM(eligible_orders.total), 0)::numeric AS revenue,
         COALESCE(SUM((
           SELECT COALESCE(SUM((line.value->>'quantity')::numeric), 0)
           FROM jsonb_array_elements(eligible_orders.items) AS line(value)
         )), 0)::numeric AS quantity_sold,
         COALESCE(SUM((
           SELECT COALESCE(SUM(
             (
               COALESCE((line.value->'menuItem'->>'price')::numeric, 0)
               - COALESCE((line.value->'menuItem'->>'costPrice')::numeric, 0)
             ) * COALESCE((line.value->>'quantity')::numeric, 0)
           ), 0)
           FROM jsonb_array_elements(eligible_orders.items) AS line(value)
         ) - eligible_orders.discount), 0)::numeric AS estimated_gross_profit
       FROM eligible_orders
       GROUP BY eligible_orders.sale_date
     )
     SELECT
       to_char(calendar.sale_date, 'YYYY-MM-DD') AS date,
       COALESCE(daily.transaction_count, 0)::int AS transaction_count,
       COALESCE(daily.quantity_sold, 0)::numeric AS quantity_sold,
       COALESCE(daily.revenue, 0)::numeric AS revenue,
       COALESCE(daily.estimated_gross_profit, 0)::numeric AS estimated_gross_profit
     FROM calendar
     LEFT JOIN daily ON daily.sale_date = calendar.sale_date
     ORDER BY calendar.sale_date ASC`,
    [days]
  );
  return rows.map((row) => ({
    date: row.date,
    transactionCount: row.transaction_count,
    quantitySold: toNumber(row.quantity_sold),
    revenue: toNumber(row.revenue),
    estimatedGrossProfit: toNumber(row.estimated_gross_profit),
  }));
};

export interface TopSellingMenu {
  menuId: string | null;
  menuName: string | null;
  category: string | null;
  quantitySold: number;
  revenue: number;
}

// Best sellers of the period by portions sold (ties by name), from the copies stored in the orders.
export const findTopSellingMenus = async (days: number, limit: number): Promise<TopSellingMenu[]> => {
  const { rows } = await query<{
    menu_id: string | null;
    menu_name: string | null;
    category: string | null;
    quantity_sold: NumericValue;
    revenue: NumericValue;
  }>(
    `WITH bounds AS (
       SELECT
         (now() AT TIME ZONE '${TIME_ZONE}')::date AS today,
         ((now() AT TIME ZONE '${TIME_ZONE}')::date - $1::integer) AS start_date
     )
     SELECT
       line.value->'menuItem'->>'id' AS menu_id,
       line.value->'menuItem'->>'name' AS menu_name,
       line.value->'menuItem'->>'category' AS category,
       SUM((line.value->>'quantity')::numeric)::numeric AS quantity_sold,
       SUM(
         COALESCE((line.value->'menuItem'->>'price')::numeric, 0)
         * COALESCE((line.value->>'quantity')::numeric, 0)
       )::numeric AS revenue
     FROM orders AS o
     CROSS JOIN bounds
     CROSS JOIN LATERAL jsonb_array_elements(o.items) AS line(value)
     WHERE o.payment_status = 'paid'
       AND o.status <> 'cancelled'
       AND (o.created_at AT TIME ZONE '${TIME_ZONE}')::date >= bounds.start_date
       AND (o.created_at AT TIME ZONE '${TIME_ZONE}')::date < bounds.today
     GROUP BY 1, 2, 3
     ORDER BY quantity_sold DESC, menu_name ASC
     LIMIT $2`,
    [days, limit]
  );
  return rows.map((row) => ({
    menuId: row.menu_id,
    menuName: row.menu_name,
    category: row.category,
    quantitySold: toNumber(row.quantity_sold),
    revenue: toNumber(row.revenue),
  }));
};

export interface MenuDemand {
  id: string;
  name: string;
  stock: number;
  isAvailable: boolean;
  quantitySold: number;
  transactionCount: number;
}

// Every menu item (by name) with the portions it sold in the period, plus how many orders the period has
// in total (0 when there are no menu items at all).
export const findMenuDemand = async (days: number): Promise<{ periodTransactionCount: number; menus: MenuDemand[] }> => {
  const { rows } = await query<{
    id: string;
    name: string;
    stock: number;
    is_available: boolean;
    quantity_sold: NumericValue;
    transaction_count: number;
    period_transaction_count: number;
  }>(
    `WITH bounds AS (
       SELECT
         (now() AT TIME ZONE '${TIME_ZONE}')::date AS today,
         ((now() AT TIME ZONE '${TIME_ZONE}')::date - $1::integer) AS start_date
     ),
     eligible_orders AS (
       SELECT o.id, o.items
       FROM orders AS o
       CROSS JOIN bounds
       WHERE o.payment_status = 'paid'
         AND o.status <> 'cancelled'
         AND (o.created_at AT TIME ZONE '${TIME_ZONE}')::date >= bounds.start_date
         AND (o.created_at AT TIME ZONE '${TIME_ZONE}')::date < bounds.today
     ),
     sales_by_menu AS (
       SELECT
         line.value->'menuItem'->>'id' AS menu_id,
         COALESCE(SUM((line.value->>'quantity')::numeric), 0)::numeric AS quantity_sold,
         COUNT(DISTINCT eligible_orders.id)::int AS transaction_count
       FROM eligible_orders
       CROSS JOIN LATERAL jsonb_array_elements(eligible_orders.items) AS line(value)
       GROUP BY line.value->'menuItem'->>'id'
     ),
     transaction_summary AS (
       SELECT COUNT(*)::int AS period_transaction_count
       FROM eligible_orders
     )
     SELECT
       menu.id,
       menu.name,
       menu.stock,
       menu.is_available,
       COALESCE(sales.quantity_sold, 0)::numeric AS quantity_sold,
       COALESCE(sales.transaction_count, 0)::int AS transaction_count,
       transaction_summary.period_transaction_count
     FROM menu_items AS menu
     CROSS JOIN transaction_summary
     LEFT JOIN sales_by_menu AS sales ON sales.menu_id = menu.id
     ORDER BY menu.name ASC`,
    [days]
  );
  return {
    periodTransactionCount: rows[0]?.period_transaction_count ?? 0,
    menus: rows.map((row) => ({
      id: row.id,
      name: row.name,
      stock: Number(row.stock),
      isAvailable: row.is_available,
      quantitySold: toNumber(row.quantity_sold),
      transactionCount: row.transaction_count,
    })),
  };
};

// --- Demand forecast (services/demand-forecast.service.ts) ---

export interface ForecastHistoryDay {
  // Today's Jakarta date, the same on every row.
  today: string;
  date: string;
  quantitySold: number;
  orders: number;
  // Orders of that day whose number starts with the simulated prefix (seedOrderHistory.ts).
  simOrders: number;
}

// One row per day for the last `days` completed days, oldest first; a day without sales is all zeros.
export const findForecastHistory = async (days: number, simulatedPrefix: string): Promise<ForecastHistoryDay[]> => {
  const { rows } = await query<{
    today: string;
    date: string;
    quantity_sold: NumericValue;
    orders: number;
    sim_orders: number;
  }>(
    `WITH bounds AS (
       SELECT (now() AT TIME ZONE '${TIME_ZONE}')::date AS today
     ),
     calendar AS (
       SELECT (bounds.today - offsets.day_offset)::date AS sale_date
       FROM bounds
       CROSS JOIN generate_series($1::integer, 1, -1) AS offsets(day_offset)
     ),
     eligible_orders AS (
       SELECT
         o.items,
         o.order_number,
         (o.created_at AT TIME ZONE '${TIME_ZONE}')::date AS sale_date
       FROM orders AS o
       CROSS JOIN bounds
       WHERE o.payment_status = 'paid'
         AND o.status <> 'cancelled'
         AND o.created_at >= ((bounds.today - $1::integer)::timestamp AT TIME ZONE '${TIME_ZONE}')
         AND o.created_at <  (bounds.today::timestamp AT TIME ZONE '${TIME_ZONE}')
     ),
     daily AS (
       SELECT
         e.sale_date,
         COUNT(*)::int AS orders,
         COUNT(*) FILTER (WHERE e.order_number LIKE $2)::int AS sim_orders,
         COALESCE(SUM((
           SELECT COALESCE(SUM((line.value->>'quantity')::numeric), 0)
           FROM jsonb_array_elements(e.items) AS line(value)
         )), 0)::numeric AS quantity_sold
       FROM eligible_orders AS e
       GROUP BY e.sale_date
     )
     SELECT
       to_char(bounds.today, 'YYYY-MM-DD') AS today,
       to_char(calendar.sale_date, 'YYYY-MM-DD') AS date,
       COALESCE(daily.quantity_sold, 0)::numeric AS quantity_sold,
       COALESCE(daily.orders, 0)::int AS orders,
       COALESCE(daily.sim_orders, 0)::int AS sim_orders
     FROM bounds
     CROSS JOIN calendar
     LEFT JOIN daily ON daily.sale_date = calendar.sale_date
     ORDER BY calendar.sale_date ASC`,
    [days, `${simulatedPrefix}%`]
  );
  return rows.map((row) => ({
    today: row.today,
    date: row.date,
    quantitySold: toNumber(row.quantity_sold),
    orders: row.orders,
    simOrders: row.sim_orders,
  }));
};

export interface MenuSales {
  menuId: string | null;
  quantitySold: number;
}

// Portions sold per menu id (from the copies stored in the orders) from Jakarta date `start` up to, but not
// including, `end`.
export const findMenuSalesBetween = async (start: string, end: string): Promise<MenuSales[]> => {
  const { rows } = await query<{ menu_id: string | null; quantity_sold: NumericValue }>(
    `SELECT
       line.value->'menuItem'->>'id' AS menu_id,
       SUM((line.value->>'quantity')::numeric)::numeric AS quantity_sold
     FROM orders AS o
     CROSS JOIN LATERAL jsonb_array_elements(o.items) AS line(value)
     WHERE o.payment_status = 'paid'
       AND o.status <> 'cancelled'
       AND o.created_at >= ($1::date::timestamp AT TIME ZONE '${TIME_ZONE}')
       AND o.created_at <  ($2::date::timestamp AT TIME ZONE '${TIME_ZONE}')
     GROUP BY 1`,
    [start, end]
  );
  return rows.map((row) => ({ menuId: row.menu_id, quantitySold: toNumber(row.quantity_sold) }));
};

export interface ForecastMenu {
  id: string;
  name: string;
  stock: number;
  isAvailable: boolean;
}

// Every menu item by name.
export const findForecastMenus = async (): Promise<ForecastMenu[]> => {
  const { rows } = await query<{ id: string; name: string; stock: number; is_available: boolean }>(
    `SELECT id, name, stock, is_available FROM menu_items ORDER BY name ASC`
  );
  return rows.map((row) => ({ id: row.id, name: row.name, stock: row.stock, isAvailable: row.is_available }));
};
