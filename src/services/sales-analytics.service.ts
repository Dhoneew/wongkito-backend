import { query } from '../db.js';

const ANALYSIS_DAYS = 7;
const TIME_ZONE = 'Asia/Jakarta';
const TOP_MENU_LIMIT = 5;

type NumericValue = number | string;

interface DailySalesRow {
  date: string;
  transaction_count: number;
  quantity_sold: NumericValue;
  revenue: NumericValue;
  estimated_gross_profit: NumericValue;
}

interface TopMenuRow {
  menu_id: string | null;
  menu_name: string | null;
  category: string | null;
  quantity_sold: NumericValue;
  revenue: NumericValue;
}

export type SalesTrendDirection = 'no_sales' | 'new_demand' | 'increasing' | 'decreasing' | 'stable';

export interface DailySalesPoint {
  date: string;
  transactionCount: number;
  quantitySold: number;
  revenue: number;
  estimatedGrossProfit: number;
}

export interface SalesAnalytics {
  meta: {
    periodDays: number;
    timezone: string;
    startDate: string;
    endDate: string;
    status: 'ready' | 'no_transactions';
  };
  summary: {
    transactionCount: number;
    quantitySold: number;
    totalRevenue: number;
    estimatedGrossProfit: number | null;
  };
  salesTrend: {
    daily: DailySalesPoint[];
    recentAverage: number;
    previousAverage: number;
    changePercent: number | null;
    direction: SalesTrendDirection;
  };
  topMenus: Array<{
    menuId: string | null;
    menuName: string;
    category: string | null;
    quantitySold: number;
    revenue: number;
  }>;
}

const toNumber = (value: NumericValue): number => Number(value);
const round2 = (value: number): number => Math.round((value + Number.EPSILON) * 100) / 100;

/**
 * Reads the seven most recently completed calendar days in Asia/Jakarta.
 * Only paid, non-cancelled orders are included. This function never writes to the database.
 */
export const getSalesAnalytics = async (): Promise<SalesAnalytics> => {
  const dailyResult = await query<DailySalesRow>(`
    WITH bounds AS (
      SELECT
        (now() AT TIME ZONE '${TIME_ZONE}')::date AS today,
        ((now() AT TIME ZONE '${TIME_ZONE}')::date - ${ANALYSIS_DAYS}::integer) AS start_date
    ),
    calendar AS (
      SELECT (bounds.today - day_offset)::date AS sale_date
      FROM bounds
      CROSS JOIN generate_series(${ANALYSIS_DAYS}, 1, -1) AS offsets(day_offset)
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
    ORDER BY calendar.sale_date ASC
  `);

  const topMenuResult = await query<TopMenuRow>(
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
    [ANALYSIS_DAYS, TOP_MENU_LIMIT]
  );

  const daily: DailySalesPoint[] = dailyResult.rows.map((row) => ({
    date: row.date,
    transactionCount: row.transaction_count,
    quantitySold: toNumber(row.quantity_sold),
    revenue: toNumber(row.revenue),
    estimatedGrossProfit: toNumber(row.estimated_gross_profit),
  }));

  const transactionCount = daily.reduce((sum, day) => sum + day.transactionCount, 0);
  const quantitySold = daily.reduce((sum, day) => sum + day.quantitySold, 0);
  const totalRevenue = daily.reduce((sum, day) => sum + day.revenue, 0);
  const grossProfitTotal = daily.reduce((sum, day) => sum + day.estimatedGrossProfit, 0);

  // Compare the latest 3 completed days with the 4 completed days before them.
  const previousDays = daily.slice(0, 4);
  const recentDays = daily.slice(4, 7);
  const previousAverage = round2(
    previousDays.reduce((sum, day) => sum + day.quantitySold, 0) / 4
  );
  const recentAverage = round2(
    recentDays.reduce((sum, day) => sum + day.quantitySold, 0) / 3
  );

  let changePercent: number | null = null;
  let direction: SalesTrendDirection = 'no_sales';

  if (quantitySold > 0 && previousAverage === 0) {
    direction = 'new_demand';
  } else if (previousAverage > 0) {
    changePercent = round2(((recentAverage - previousAverage) / previousAverage) * 100);
    direction = changePercent > 0 ? 'increasing' : changePercent < 0 ? 'decreasing' : 'stable';
  }

  const topMenus = topMenuResult.rows.map((row) => ({
    menuId: row.menu_id,
    menuName: row.menu_name ?? 'Menu tidak diketahui',
    category: row.category,
    quantitySold: toNumber(row.quantity_sold),
    revenue: toNumber(row.revenue),
  }));

  const startDate = daily[0]?.date ?? '';
  const endDate = daily[daily.length - 1]?.date ?? '';

  return {
    meta: {
      periodDays: ANALYSIS_DAYS,
      timezone: TIME_ZONE,
      startDate,
      endDate,
      status: transactionCount > 0 ? 'ready' : 'no_transactions',
    },
    summary: {
      transactionCount,
      quantitySold,
      totalRevenue,
      estimatedGrossProfit: transactionCount > 0 ? grossProfitTotal : null,
    },
    salesTrend: {
      daily,
      recentAverage,
      previousAverage,
      changePercent,
      direction,
    },
    topMenus,
  };
};
