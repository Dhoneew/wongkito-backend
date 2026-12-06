import { type DailySales, findDailySales, findTopSellingMenus } from '../models/analytics.model.js';

const ANALYSIS_DAYS = 7;
const TIME_ZONE = 'Asia/Jakarta';
const TOP_MENU_LIMIT = 5;

export type SalesTrendDirection = 'no_sales' | 'new_demand' | 'increasing' | 'decreasing' | 'stable';

export type DailySalesPoint = DailySales;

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

const round2 = (value: number): number => Math.round((value + Number.EPSILON) * 100) / 100;

/**
 * Reads the seven most recently completed calendar days in Asia/Jakarta.
 * Only paid, non-cancelled orders are included. This function never writes to the database.
 * The queries are in models/analytics.model.ts; this file only does the calculations.
 */
export const getSalesAnalytics = async (): Promise<SalesAnalytics> => {
  const daily = await findDailySales(ANALYSIS_DAYS);
  const topMenuRows = await findTopSellingMenus(ANALYSIS_DAYS, TOP_MENU_LIMIT);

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

  const topMenus = topMenuRows.map((row) => ({
    menuId: row.menuId,
    menuName: row.menuName ?? 'Menu tidak diketahui',
    category: row.category,
    quantitySold: row.quantitySold,
    revenue: row.revenue,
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
