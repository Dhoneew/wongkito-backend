import { findMenuDemand } from '../models/analytics.model.js';
import { findAllStock } from '../models/inventory.model.js';

const ANALYSIS_DAYS = 7;
const FORECAST_DAYS = 3;
const TIME_ZONE = 'Asia/Jakarta';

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

const round2 = (value: number): number => Math.round((value + Number.EPSILON) * 100) / 100;

/**
 * Reads menu portions and raw-material inventory without changing stock.
 * Menu demand is estimated from the seven most recently completed calendar days.
 * Raw-material purchasing suggestions only restore stock to its configured minimum;
 * they are not inferred from menu recipes because no recipe/BOM data exists.
 * The queries are in models/; this file only does the calculations.
 */
export const getStockAnalytics = async (): Promise<StockAnalytics> => {
  const { periodTransactionCount, menus } = await findMenuDemand(ANALYSIS_DAYS);
  const rawMaterials = await findAllStock();

  const menuStock: MenuStockAnalyticsItem[] = menus.map((menu) => {
    const { quantitySold } = menu;
    const currentStock = menu.stock;
    const hasHistory = periodTransactionCount > 0 && quantitySold > 0;
    const averageDailySales = hasHistory ? round2(quantitySold / ANALYSIS_DAYS) : null;
    const forecastedDemand = hasHistory
      ? Math.ceil((quantitySold / ANALYSIS_DAYS) * FORECAST_DAYS)
      : null;
    const recommendedAdditionalPortions = hasHistory && menu.isAvailable
      ? Math.max(0, forecastedDemand! - currentStock)
      : null;

    let status: MenuStockStatus;
    if (!menu.isAvailable) {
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
      menuId: menu.id,
      menuName: menu.name,
      isAvailable: menu.isAvailable,
      currentStock,
      quantitySold,
      transactionCount: menu.transactionCount,
      averageDailySales,
      forecastDays: FORECAST_DAYS,
      forecastedDemand,
      recommendedAdditionalPortions,
      status,
    };
  });

  const rawMaterialStock: RawMaterialStockAnalyticsItem[] = rawMaterials.map((item) => {
    const { currentStock } = item;
    const minimumStock = item.minStock;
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
      stockItemId: item.id,
      name: item.name,
      category: item.category,
      unit: item.unit,
      currentStock,
      minimumStock,
      costPerUnit: item.costPerUnit,
      supplier: item.supplier,
      recommendedPurchaseQuantity,
      estimatedPurchaseCost:
        recommendedPurchaseQuantity > 0 && item.costPerUnit > 0
          ? round2(recommendedPurchaseQuantity * item.costPerUnit)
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
