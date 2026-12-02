import { query } from '../db.js';

const ANALYSIS_DAYS = 7;
const FORECAST_DAYS = 3;
const TIME_ZONE = 'Asia/Jakarta';

type NumericValue = number | string;

interface MenuStockRow {
  id: string;
  name: string;
  stock: number;
  is_available: boolean;
  quantity_sold: NumericValue;
  transaction_count: number;
  period_transaction_count: number;
}

interface RawMaterialStockRow {
  id: string;
  name: string;
  category: string;
  unit: string;
  current_stock: NumericValue;
  min_stock: NumericValue;
  cost_per_unit: number;
  supplier: string | null;
}

export type MenuStockStatus =
  | 'insufficient_history'
  | 'no_recent_sales'
  | 'unavailable'
  | 'restock_recommended'
  | 'stock_sufficient';

export type RawMaterialStockStatus = 'below_minimum' | 'at_minimum' | 'above_minimum';

export interface MenuStockAnalyticsItem {
  menuId: string;
  menuName: string;
  isAvailable: boolean;
  currentStock: number;
  quantitySold: number;
  transactionCount: number;
  averageDailySales: number | null;
  forecastDays: number;
  forecastedDemand: number | null;
  recommendedAdditionalPortions: number | null;
  status: MenuStockStatus;
}

export interface RawMaterialStockAnalyticsItem {
  stockItemId: string;
  name: string;
  category: string;
  unit: string;
  currentStock: number;
  minimumStock: number;
  costPerUnit: number;
  supplier: string | null;
  recommendedPurchaseQuantity: number;
  estimatedPurchaseCost: number | null;
  status: RawMaterialStockStatus;
}

export interface StockAnalytics {
  meta: {
    analysisDays: number;
    forecastDays: number;
    timezone: string;
    status: 'ready' | 'no_transactions';
  };
  menuStock: MenuStockAnalyticsItem[];
  rawMaterialStock: RawMaterialStockAnalyticsItem[];
  procurement: {
    menuRestockCount: number;
    rawMaterialCriticalCount: number;
    rawMaterialAtMinimumCount: number;
    estimatedPurchaseCost: number | null;
  };
}

const toNumber = (value: NumericValue): number => Number(value);
const round2 = (value: number): number => Math.round((value + Number.EPSILON) * 100) / 100;

/**
 * Reads menu portions and raw-material inventory without changing stock.
 * Menu demand is estimated from the seven most recently completed calendar days.
 * Raw-material purchasing suggestions only restore stock to its configured minimum;
 * they are not inferred from menu recipes because no recipe/BOM data exists.
 */
export const getStockAnalytics = async (): Promise<StockAnalytics> => {
  const menuResult = await query<MenuStockRow>(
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
    [ANALYSIS_DAYS]
  );

  const rawMaterialResult = await query<RawMaterialStockRow>(
    `SELECT
       id,
       name,
       category,
       unit,
       current_stock,
       min_stock,
       cost_per_unit,
       supplier
     FROM stock_items
     ORDER BY name ASC`
  );

  const periodTransactionCount = menuResult.rows[0]?.period_transaction_count ?? 0;

  const menuStock: MenuStockAnalyticsItem[] = menuResult.rows.map((row) => {
    const quantitySold = toNumber(row.quantity_sold);
    const currentStock = Number(row.stock);
    const hasHistory = periodTransactionCount > 0 && quantitySold > 0;
    const averageDailySales = hasHistory ? round2(quantitySold / ANALYSIS_DAYS) : null;
    const forecastedDemand = hasHistory
      ? Math.ceil((quantitySold / ANALYSIS_DAYS) * FORECAST_DAYS)
      : null;
    const recommendedAdditionalPortions = hasHistory && row.is_available
      ? Math.max(0, forecastedDemand! - currentStock)
      : null;

    let status: MenuStockStatus;
    if (!row.is_available) {
      status = 'unavailable';
    } else if (periodTransactionCount === 0) {
      status = 'insufficient_history';
    } else if (!hasHistory) {
      status = 'no_recent_sales';
    } else if (recommendedAdditionalPortions! > 0) {
      status = 'restock_recommended';
    } else {
      status = 'stock_sufficient';
    }

    return {
      menuId: row.id,
      menuName: row.name,
      isAvailable: row.is_available,
      currentStock,
      quantitySold,
      transactionCount: row.transaction_count,
      averageDailySales,
      forecastDays: FORECAST_DAYS,
      forecastedDemand,
      recommendedAdditionalPortions,
      status,
    };
  });

  const rawMaterialStock: RawMaterialStockAnalyticsItem[] = rawMaterialResult.rows.map((row) => {
    const currentStock = toNumber(row.current_stock);
    const minimumStock = toNumber(row.min_stock);
    const recommendedPurchaseQuantity = round2(Math.max(0, minimumStock - currentStock));

    let status: RawMaterialStockStatus;
    if (currentStock < minimumStock) {
      status = 'below_minimum';
    } else if (currentStock === minimumStock) {
      status = 'at_minimum';
    } else {
      status = 'above_minimum';
    }

    return {
      stockItemId: row.id,
      name: row.name,
      category: row.category,
      unit: row.unit,
      currentStock,
      minimumStock,
      costPerUnit: row.cost_per_unit,
      supplier: row.supplier,
      recommendedPurchaseQuantity,
      estimatedPurchaseCost:
        recommendedPurchaseQuantity > 0 && row.cost_per_unit > 0
          ? round2(recommendedPurchaseQuantity * row.cost_per_unit)
          : recommendedPurchaseQuantity === 0
            ? 0
            : null,
      status,
    };
  });

  const menuRestockCount = menuStock.filter(
    (item) => item.status === 'restock_recommended'
  ).length;
  const rawMaterialCriticalCount = rawMaterialStock.filter(
    (item) => item.status === 'below_minimum'
  ).length;
  const rawMaterialAtMinimumCount = rawMaterialStock.filter(
    (item) => item.status === 'at_minimum'
  ).length;

  const materialsNeedingPurchase = rawMaterialStock.filter(
    (item) => item.recommendedPurchaseQuantity > 0
  );
  const canCalculatePurchaseCost = materialsNeedingPurchase.every(
    (item) => item.estimatedPurchaseCost !== null
  );
  const estimatedPurchaseCost = canCalculatePurchaseCost
    ? round2(
        materialsNeedingPurchase.reduce(
          (total, item) => total + (item.estimatedPurchaseCost ?? 0),
          0
        )
      )
    : null;

  return {
    meta: {
      analysisDays: ANALYSIS_DAYS,
      forecastDays: FORECAST_DAYS,
      timezone: TIME_ZONE,
      status: periodTransactionCount > 0 ? 'ready' : 'no_transactions',
    },
    menuStock,
    rawMaterialStock,
    procurement: {
      menuRestockCount,
      rawMaterialCriticalCount,
      rawMaterialAtMinimumCount,
      estimatedPurchaseCost,
    },
  };
};
