import type { Request, Response } from 'express';
import { getSalesAnalytics } from '../services/sales-analytics.service.js';
import { getStockAnalytics } from '../services/stock-analytics.service.js';

/**
 * POST /api/dashboard/ai-analysis — dashboard AI analysis payload (route access is restricted to Owner).
 * Combines deterministic analytics only; no external AI provider is called here.
 * This controller reads data and never changes orders, menu stock, or raw-material stock.
 */
export const getAiAnalysis = async (_req: Request, res: Response): Promise<void> => {
  const [sales, stock] = await Promise.all([
    getSalesAnalytics(),
    getStockAnalytics(),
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
  });
};
