import { findForecastHistory, findForecastMenus, findMenuSalesBetween } from '../models/analytics.model.js';
import {
  HORIZON_DAYS,
  WEEKDAY_LABELS,
  addDays,
  buildForecast,
  computeWeeklyTrend,
  weekdayOf,
  type BacktestResult,
  type DayPoint,
  type ForecastMethod,
  type TrendDirection,
} from '../utils/forecast-model.js';

const TIME_ZONE = 'Asia/Jakarta';
/** Seberapa jauh ke belakang riwayat dibaca (hari selesai, tidak termasuk hari ini). */
const HISTORY_DAYS = 90;
/** Jendela untuk menghitung porsi (share) tiap menu terhadap total penjualan. */
const MENU_SHARE_DAYS = 28;
const SIMULATED_PREFIX = 'SIM-';

export type ForecastDataSource = 'none' | 'simulated' | 'mixed' | 'real';
export type ForecastStatus = 'ready' | 'limited_history' | 'no_history';
export type MenuForecastStatus = 'unavailable' | 'no_recent_sales' | 'restock_recommended' | 'stock_sufficient';

export interface DemandForecast {
  meta: {
    status: ForecastStatus;
    method: ForecastMethod | null;
    timezone: string;
    historyDays: number;
    historyStart: string | null;
    historyEnd: string | null;
    horizonDays: number;
    forecastStart: string | null;
    dataSource: ForecastDataSource;
    simulatedSharePercent: number | null;
    /** Teks siap tampil tentang asal data; null bila data sudah sepenuhnya nyata. */
    dataNote: string | null;
  };
  accuracy: BacktestResult | null;
  totalForecast: number | null;
  daily: Array<{ date: string; weekday: string; forecastQuantity: number }>;
  trend: {
    recentWeekTotal: number;
    previousWeekTotal: number;
    changePercent: number | null;
    direction: TrendDirection;
  } | null;
  weekdayPattern: Array<{ weekday: string; index: number }> | null;
  menus: Array<{
    menuId: string;
    menuName: string;
    isAvailable: boolean;
    currentStock: number;
    sharePercent: number;
    forecastedDemand: number | null;
    recommendedAdditionalPortions: number | null;
    status: MenuForecastStatus;
  }>;
  stockSummary: {
    menuRestockCount: number;
  };
}

const round2 = (value: number): number => Math.round((value + Number.EPSILON) * 100) / 100;

const classifyDataSource = (orders: number, simOrders: number): { source: ForecastDataSource; share: number | null } => {
  if (orders === 0) return { source: 'none', share: null };
  const share = round2((simOrders / orders) * 100);
  if (simOrders === 0) return { source: 'real', share };
  return { source: share >= 50 ? 'simulated' : 'mixed', share };
};

const buildDataNote = (source: ForecastDataSource, share: number | null): string | null => {
  if (source === 'simulated') {
    return `Riwayat ini sebagian besar (${share}%) adalah data simulasi, jadi akurasi menunjukkan kemampuan model pada data simulasi, bukan pada penjualan nyata.`;
  }
  if (source === 'mixed') {
    return `Sebagian riwayat (${share}%) masih data simulasi. Akurasi akan makin mencerminkan penjualan nyata seiring bertambahnya pesanan asli.`;
  }
  return null;
};

const emptyForecast = (status: ForecastStatus, historyDays: number, today: string | null): DemandForecast => ({
  meta: {
    status,
    method: null,
    timezone: TIME_ZONE,
    historyDays,
    historyStart: null,
    historyEnd: null,
    horizonDays: HORIZON_DAYS,
    forecastStart: today,
    dataSource: 'none',
    simulatedSharePercent: null,
    dataNote: null,
  },
  accuracy: null,
  totalForecast: null,
  daily: [],
  trend: null,
  weekdayPattern: null,
  menus: [],
  stockSummary: { menuRestockCount: 0 },
});

/**
 * Prediksi permintaan 7 hari ke depan dari seluruh riwayat (sampai HISTORY_DAYS hari ke belakang).
 * Hanya membaca database: tidak mengubah pesanan, stok menu, maupun stok bahan baku.
 * Pesanan yang dihitung: sudah dibayar dan tidak dibatalkan (sama seperti analitik lain).
 * The queries are in models/analytics.model.ts; this file only does the calculations.
 */
export const getDemandForecast = async (): Promise<DemandForecast> => {
  const history = await findForecastHistory(HISTORY_DAYS, SIMULATED_PREFIX);

  const today = history[0]?.today ?? null;

  // Hari-hari kosong sebelum penjualan pertama bukan "hari sepi", jadi dibuang dari awal deret.
  const firstSalesIndex = history.findIndex((row) => row.orders > 0);
  if (firstSalesIndex === -1) return emptyForecast('no_history', 0, today);

  const rows = history.slice(firstSalesIndex);
  const points: DayPoint[] = rows.map((row) => ({ date: row.date, value: row.quantitySold }));
  const totalOrders = rows.reduce((total, row) => total + row.orders, 0);
  const simOrders = rows.reduce((total, row) => total + row.simOrders, 0);
  const { source, share } = classifyDataSource(totalOrders, simOrders);

  const run = buildForecast(points);
  if (!run || !today) return emptyForecast('no_history', points.length, today);

  const trend = computeWeeklyTrend(points);

  const daily = run.dates.map((date, i) => ({
    date,
    weekday: WEEKDAY_LABELS[weekdayOf(date)],
    forecastQuantity: Math.round(run.values[i]),
  }));
  const totalForecast = daily.reduce((total, day) => total + day.forecastQuantity, 0);

  const weekdayPattern = run.weekdayFactors
    ? [1, 2, 3, 4, 5, 6, 0].map((dow) => ({
        weekday: WEEKDAY_LABELS[dow],
        index: round2(run.weekdayFactors![dow]),
      }))
    : null;

  // Porsi tiap menu dari total penjualan jendela terakhir, dikalikan prediksi total per hari.
  // Cara ini menjaga jumlah prediksi per menu konsisten dengan prediksi total dan lebih stabil
  // daripada memodelkan tiap menu yang datanya jarang.
  const shareStart = addDays(rows[rows.length - 1].date, -(MENU_SHARE_DAYS - 1));
  const [menuSales, menuItems] = await Promise.all([findMenuSalesBetween(shareStart, today), findForecastMenus()]);

  const soldByMenu = new Map<string, number>();
  for (const row of menuSales) {
    if (row.menuId) soldByMenu.set(row.menuId, row.quantitySold);
  }
  const totalSold = Array.from(soldByMenu.values()).reduce((total, value) => total + value, 0);
  const weekForecastTotal = run.values.reduce((total, value) => total + value, 0);

  const menus = menuItems.map((row) => {
    const sold = soldByMenu.get(row.id) ?? 0;
    const menuShare = totalSold > 0 ? sold / totalSold : 0;
    const currentStock = Number(row.stock);
    const hasSales = sold > 0;
    const forecastedDemand = hasSales ? Math.ceil(weekForecastTotal * menuShare) : null;
    const recommendedAdditionalPortions = hasSales && row.isAvailable
      ? Math.max(0, forecastedDemand! - currentStock)
      : null;

    let status: MenuForecastStatus;
    if (!row.isAvailable) status = 'unavailable';
    else if (!hasSales) status = 'no_recent_sales';
    else if (recommendedAdditionalPortions! > 0) status = 'restock_recommended';
    else status = 'stock_sufficient';

    return {
      menuId: row.id,
      menuName: row.name,
      isAvailable: row.isAvailable,
      currentStock,
      sharePercent: round2(menuShare * 100),
      forecastedDemand,
      recommendedAdditionalPortions,
      status,
    };
  }).sort((a, b) => b.sharePercent - a.sharePercent || a.menuName.localeCompare(b.menuName));

  return {
    meta: {
      status: run.backtest ? 'ready' : 'limited_history',
      method: run.method,
      timezone: TIME_ZONE,
      historyDays: points.length,
      historyStart: points[0].date,
      historyEnd: points[points.length - 1].date,
      horizonDays: HORIZON_DAYS,
      forecastStart: run.dates[0],
      dataSource: source,
      simulatedSharePercent: share,
      dataNote: buildDataNote(source, share),
    },
    accuracy: run.backtest,
    totalForecast,
    daily,
    trend,
    weekdayPattern,
    menus,
    stockSummary: {
      menuRestockCount: menus.filter((menu) => menu.status === 'restock_recommended').length,
    },
  };
};
