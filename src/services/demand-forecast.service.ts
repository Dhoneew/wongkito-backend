import { query } from '../db.js';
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

type NumericValue = number | string;

interface DailyRow {
  today: string;
  date: string;
  quantity_sold: NumericValue;
  orders: number;
  sim_orders: number;
}

interface MenuShareRow {
  menu_id: string | null;
  quantity_sold: NumericValue;
}

interface MenuRow {
  id: string;
  name: string;
  stock: number;
  is_available: boolean;
}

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

const toNumber = (value: NumericValue): number => Number(value);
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
 */
export const getDemandForecast = async (): Promise<DemandForecast> => {
  const dailyResult = await query<DailyRow>(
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
    [HISTORY_DAYS, `${SIMULATED_PREFIX}%`]
  );

  const today = dailyResult.rows[0]?.today ?? null;

  // Hari-hari kosong sebelum penjualan pertama bukan "hari sepi", jadi dibuang dari awal deret.
  const firstSalesIndex = dailyResult.rows.findIndex((row) => row.orders > 0);
  if (firstSalesIndex === -1) return emptyForecast('no_history', 0, today);

  const rows = dailyResult.rows.slice(firstSalesIndex);
  const points: DayPoint[] = rows.map((row) => ({ date: row.date, value: toNumber(row.quantity_sold) }));
  const totalOrders = rows.reduce((total, row) => total + row.orders, 0);
  const simOrders = rows.reduce((total, row) => total + row.sim_orders, 0);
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
  const [menuShareResult, menuResult] = await Promise.all([
    query<MenuShareRow>(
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
      [shareStart, today]
    ),
    query<MenuRow>(`SELECT id, name, stock, is_available FROM menu_items ORDER BY name ASC`),
  ]);

  const soldByMenu = new Map<string, number>();
  for (const row of menuShareResult.rows) {
    if (row.menu_id) soldByMenu.set(row.menu_id, toNumber(row.quantity_sold));
  }
  const totalSold = Array.from(soldByMenu.values()).reduce((total, value) => total + value, 0);
  const weekForecastTotal = run.values.reduce((total, value) => total + value, 0);

  const menus = menuResult.rows.map((row) => {
    const sold = soldByMenu.get(row.id) ?? 0;
    const menuShare = totalSold > 0 ? sold / totalSold : 0;
    const currentStock = Number(row.stock);
    const hasSales = sold > 0;
    const forecastedDemand = hasSales ? Math.ceil(weekForecastTotal * menuShare) : null;
    const recommendedAdditionalPortions = hasSales && row.is_available
      ? Math.max(0, forecastedDemand! - currentStock)
      : null;

    let status: MenuForecastStatus;
    if (!row.is_available) status = 'unavailable';
    else if (!hasSales) status = 'no_recent_sales';
    else if (recommendedAdditionalPortions! > 0) status = 'restock_recommended';
    else status = 'stock_sufficient';

    return {
      menuId: row.id,
      menuName: row.name,
      isAvailable: row.is_available,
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
