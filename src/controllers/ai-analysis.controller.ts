import type { Request, Response } from 'express';
import { getSalesAnalytics } from '../services/sales-analytics.service.js';
import { getStockAnalytics } from '../services/stock-analytics.service.js';
import { getDemandForecast } from '../services/demand-forecast.service.js';

/**
 * POST /api/dashboard/ai-analysis — dashboard AI analysis payload (route access is restricted to Owner).
 * Combines deterministic analytics and a local statistical forecast only; no external AI provider is called here.
 * This controller reads data and never changes orders, menu stock, or raw-material stock.
 */
export const getAiAnalysis = async (_req: Request, res: Response): Promise<void> => {
  const [sales, stock, forecast] = await Promise.all([
    getSalesAnalytics(),
    getStockAnalytics(),
    // The forecast is additive: if it fails, the existing panel data is still returned.
    getDemandForecast().catch((error: unknown) => {
      console.error('[ai-analysis] demand forecast failed', error);
      return null;
    }),
  ]);

  res.json({
    meta: {
      periodDays: sales.meta.periodDays,
      forecastDays: stock.meta.forecastDays,
      timezone: sales.meta.timezone,
      startDate: sales.meta.startDate,
      endDate: sales.meta.endDate,
      status: sales.meta.status,
      generatedAt: new Date().toISOString(),
    },
    summary: sales.summary,
    salesTrend: sales.salesTrend,
    topMenus: sales.topMenus,
    menuStock: stock.menuStock,
    rawMaterialStock: stock.rawMaterialStock,
    procurement: stock.procurement,
    forecast,
  });
};
