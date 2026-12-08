/**
 * Model prediksi permintaan harian (TypeScript murni, tanpa API berbayar, tanpa paket tambahan).
 *
 * Cara kerja:
 *  1. Pola hari-dalam-seminggu: tiap hari (Senin..Minggu) diberi indeks = rata-rata hari itu
 *     dibagi rata-rata keseluruhan (Sabtu ramai -> indeks > 1).
 *  2. Level terbaru: data dibersihkan dari pola hari (dibagi indeks), lalu dihaluskan dengan
 *     exponential smoothing sehingga hari-hari terbaru berbobot lebih besar.
 *  3. Prediksi hari ke-h = level x indeks hari tersebut.
 *  4. Backtest: 14 hari terakhir disembunyikan (2 blok x 7 hari) dan diprediksi, lalu dibandingkan
 *     dengan kenyataan dan dengan metode lama (rata-rata 7 hari terakhir, datar).
 *     Model hanya dipakai bila galat rata-rata (MAE) lebih kecil daripada metode lama.
 *
 * File ini tidak membaca atau menulis database.
 */

export const HORIZON_DAYS = 7;
export const BACKTEST_BLOCK_DAYS = 7;
export const BACKTEST_BLOCKS = 2;
/** Riwayat minimum agar backtest punya >= 4 minggu data latih pada blok paling awal. */
export const MIN_BACKTEST_HISTORY_DAYS = 28 + BACKTEST_BLOCK_DAYS * BACKTEST_BLOCKS;
export const MIN_ANY_HISTORY_DAYS = 7;
export const SMOOTHING_ALPHA = 0.3;
/** Batas bawah indeks hari agar pembagian tidak meledak. */
const MIN_FACTOR = 0.05;
/** Perubahan di bawah ini (persen) dianggap stabil. */
export const STABLE_THRESHOLD_PERCENT = 3;

export const WEEKDAY_LABELS = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'] as const;

export interface DayPoint {
  /** YYYY-MM-DD (tanggal kalender Asia/Jakarta) */
  date: string;
  value: number;
}

export interface ErrorMetrics {
  /** Rata-rata galat absolut (porsi/hari) */
  mae: number;
  /** Rata-rata galat persentase; hari dengan nilai nyata 0 dilewati. null bila tidak ada hari valid */
  mape: number | null;
  /** Total galat absolut / total nilai nyata (persen). Lebih stabil daripada MAPE */
  wape: number | null;
}

export interface BacktestResult {
  holdoutDays: number;
  evaluatedBlocks: number;
  model: ErrorMetrics;
  baseline: ErrorMetrics;
  /** Positif = model lebih akurat daripada metode lama (berdasarkan MAE) */
  improvementPercent: number | null;
  modelSelected: boolean;
}

export type ForecastMethod = 'weekday_smoothing' | 'moving_average';

export interface ForecastRun {
  method: ForecastMethod;
  /** Prediksi untuk HORIZON_DAYS hari setelah titik terakhir data */
  values: number[];
  dates: string[];
  /** Indeks per hari (index 0 = Minggu). null bila metode rata-rata biasa */
  weekdayFactors: number[] | null;
  backtest: BacktestResult | null;
}

const round2 = (value: number): number => Math.round((value + Number.EPSILON) * 100) / 100;
const sum = (values: number[]): number => values.reduce((total, value) => total + value, 0);
const mean = (values: number[]): number => (values.length === 0 ? 0 : sum(values) / values.length);

export const addDays = (date: string, days: number): string => {
  const base = new Date(`${date}T00:00:00Z`);
  base.setUTCDate(base.getUTCDate() + days);
  return base.toISOString().slice(0, 10);
};

/** 0 = Minggu ... 6 = Sabtu. Tanggal diperlakukan sebagai tanggal kalender polos. */
export const weekdayOf = (date: string): number => new Date(`${date}T00:00:00Z`).getUTCDay();

/** Indeks hari-dalam-seminggu (rata-rata 7 indeks = 1). Hari tanpa data memakai 1. */
export const computeWeekdayFactors = (points: DayPoint[]): number[] => {
  const buckets: number[][] = [[], [], [], [], [], [], []];
  for (const point of points) buckets[weekdayOf(point.date)].push(point.value);

  const overall = mean(points.map((point) => point.value));
  if (overall <= 0) return [1, 1, 1, 1, 1, 1, 1];

  const raw = buckets.map((bucket) => (bucket.length === 0 ? 1 : Math.max(MIN_FACTOR, mean(bucket) / overall)));
  const rawMean = mean(raw);
  return raw.map((factor) => factor / rawMean);
};

/** Level terbaru dari data yang sudah dibersihkan dari pola hari (exponential smoothing). */
export const computeLevel = (points: DayPoint[], factors: number[], alpha = SMOOTHING_ALPHA): number => {
  if (points.length === 0) return 0;
  const deseasonalised = points.map((point) => point.value / Math.max(MIN_FACTOR, factors[weekdayOf(point.date)]));
  let level = deseasonalised[0];
  for (let i = 1; i < deseasonalised.length; i += 1) {
    level = alpha * deseasonalised[i] + (1 - alpha) * level;
  }
  return level;
};

const forecastDates = (lastDate: string, horizon: number): string[] =>
  Array.from({ length: horizon }, (_, i) => addDays(lastDate, i + 1));

/** Metode lama: rata-rata (sampai) 7 hari terakhir, dipakai datar untuk semua hari ke depan. */
export const forecastMovingAverage = (points: DayPoint[], horizon = HORIZON_DAYS): number[] => {
  const recent = points.slice(-7).map((point) => point.value);
  const level = mean(recent);
  return Array.from({ length: horizon }, () => level);
};

export const forecastWeekdaySmoothing = (
  points: DayPoint[],
  horizon = HORIZON_DAYS
): { values: number[]; factors: number[] } => {
  const factors = computeWeekdayFactors(points);
  const level = computeLevel(points, factors);
  const lastDate = points[points.length - 1].date;
  const values = forecastDates(lastDate, horizon).map((date) => Math.max(0, level * factors[weekdayOf(date)]));
  return { values, factors };
};

const computeMetrics = (actual: number[], predicted: number[]): ErrorMetrics => {
  const absErrors = actual.map((value, i) => Math.abs(value - predicted[i]));
  const validForMape = actual.map((value, i) => ({ value, i })).filter((entry) => entry.value > 0);
  const totalActual = sum(actual);
  return {
    mae: round2(mean(absErrors)),
    mape: validForMape.length === 0
      ? null
      : round2(mean(validForMape.map(({ value, i }) => (absErrors[i] / value) * 100))),
    wape: totalActual > 0 ? round2((sum(absErrors) / totalActual) * 100) : null,
  };
};

/**
 * Backtest "rolling origin": untuk tiap blok 7 hari terakhir, model dilatih hanya dengan data
 * SEBELUM blok itu, lalu diprediksi dan dibandingkan dengan kenyataan. Tidak ada kebocoran data.
 */
export const runBacktest = (points: DayPoint[]): BacktestResult | null => {
  if (points.length < MIN_BACKTEST_HISTORY_DAYS) return null;

  const actual: number[] = [];
  const modelPred: number[] = [];
  const baselinePred: number[] = [];

  for (let block = BACKTEST_BLOCKS; block >= 1; block -= 1) {
    const origin = points.length - block * BACKTEST_BLOCK_DAYS;
    const train = points.slice(0, origin);
    const test = points.slice(origin, origin + BACKTEST_BLOCK_DAYS);
    const model = forecastWeekdaySmoothing(train, BACKTEST_BLOCK_DAYS).values;
    const baseline = forecastMovingAverage(train, BACKTEST_BLOCK_DAYS);
    actual.push(...test.map((point) => point.value));
    modelPred.push(...model);
    baselinePred.push(...baseline);
  }

  const model = computeMetrics(actual, modelPred);
  const baseline = computeMetrics(actual, baselinePred);
  const improvementPercent = baseline.mae > 0 ? round2(((baseline.mae - model.mae) / baseline.mae) * 100) : null;

  return {
    holdoutDays: BACKTEST_BLOCKS * BACKTEST_BLOCK_DAYS,
    evaluatedBlocks: BACKTEST_BLOCKS,
    model,
    baseline,
    improvementPercent,
    modelSelected: model.mae < baseline.mae,
  };
};

/**
 * Titik masuk utama. `points` harus harian berurutan tanpa celah (hari tanpa penjualan bernilai 0)
 * dan berakhir pada hari terakhir yang sudah selesai (kemarin).
 */
export const buildForecast = (points: DayPoint[], horizon = HORIZON_DAYS): ForecastRun | null => {
  if (points.length < MIN_ANY_HISTORY_DAYS) return null;
  const lastDate = points[points.length - 1].date;
  const dates = forecastDates(lastDate, horizon);
  const backtest = runBacktest(points);

  if (backtest?.modelSelected) {
    const { values, factors } = forecastWeekdaySmoothing(points, horizon);
    return { method: 'weekday_smoothing', values, dates, weekdayFactors: factors, backtest };
  }

  return {
    method: 'moving_average',
    values: forecastMovingAverage(points, horizon),
    dates,
    weekdayFactors: points.length >= 14 ? computeWeekdayFactors(points) : null,
    backtest,
  };
};

/**
 * Tren yang netral terhadap hari: 7 hari terakhir vs 7 hari sebelumnya. Tiap jendela memuat
 * setiap hari dalam seminggu tepat sekali, jadi lonjakan akhir pekan tidak terbaca sebagai tren.
 */
export type TrendDirection = 'no_sales' | 'new_demand' | 'increasing' | 'decreasing' | 'stable';

export const computeWeeklyTrend = (points: DayPoint[]): {
  recentWeekTotal: number;
  previousWeekTotal: number;
  changePercent: number | null;
  direction: TrendDirection;
} | null => {
  if (points.length < 14) return null;
  const recentWeekTotal = sum(points.slice(-7).map((point) => point.value));
  const previousWeekTotal = sum(points.slice(-14, -7).map((point) => point.value));

  if (recentWeekTotal === 0 && previousWeekTotal === 0) {
    return { recentWeekTotal, previousWeekTotal, changePercent: null, direction: 'no_sales' };
  }
  if (previousWeekTotal === 0) {
    return { recentWeekTotal, previousWeekTotal, changePercent: null, direction: 'new_demand' };
  }
  const changePercent = round2(((recentWeekTotal - previousWeekTotal) / previousWeekTotal) * 100);
  const direction: TrendDirection = Math.abs(changePercent) < STABLE_THRESHOLD_PERCENT
    ? 'stable'
    : changePercent > 0 ? 'increasing' : 'decreasing';
  return { recentWeekTotal, previousWeekTotal, changePercent, direction };
};
