// Mengisi tabel `orders` dengan RIWAYAT TRANSAKSI SIMULASI (bukan transaksi sungguhan).
// Tujuannya: memberi data historis untuk analisis penjualan dan model prediksi.
//
//   npm run seed-orders                 → isi 56 hari terakhir (sampai kemarin)
//   npm run seed-orders -- --days=84    → isi 84 hari
//   npm run seed-orders -- --seed=7     → pola acak lain (default 2026; seed sama = data sama)
//   npm run seed-orders:clear           → hapus semua data simulasi
//
// Aman karena:
//   - Hanya menulis ke tabel `orders`. Stok menu dan stok bahan baku TIDAK diubah.
//   - Semua baris memakai nomor pesanan berawalan `SIM-` dan catatan "[DATA SIMULASI]",
//     jadi tidak bercampur dengan pesanan asli (`WK-...`) dan bisa dihapus bersih.
//   - Bisa dijalankan berulang: data `SIM-` lama dihapus dulu, lalu dibuat ulang
//     relatif terhadap tanggal hari ini (jalankan lagi menjelang demo).
//   - Satu transaksi: kalau gagal, tidak ada data setengah jadi.
//   - Menolak database non-lokal / NODE_ENV=production kecuali dikonfirmasi.
//
// Menu, harga, modal, pajak, dan kasir dibaca dari database, bukan ditulis tetap di sini.
// Membaca DATABASE_URL dari .env.

import pg from 'pg';

// --- Konstanta umum -----------------------------------------------------------------------

const PREFIX = 'SIM-';
const NOTE = '[DATA SIMULASI]';
const TZ = 'Asia/Jakarta';
const TZ_OFFSET = '+07:00';
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);
const INSERT_BATCH = 200;

// --- Asumsi model simulasi (ubah di sini kalau mau) ---------------------------------------
// Ini ASUMSI, bukan data nyata. Tuliskan sebagai asumsi simulasi di laporan.

const BASE_ORDERS_PER_DAY = 72;
// Indeks 0 = Minggu ... 6 = Sabtu.
const WEEKDAY_FACTOR = [1.3, 0.85, 0.85, 0.9, 0.95, 1.2, 1.45];
const DAILY_GROWTH = 0.0025; // tren naik pelan-pelan per hari
const PAYDAY_FACTOR = 1.1; // tanggal 25-28 dan 1-2
const RAIN_PROB = 0.12; // hari hujan: sepi, tidak diketahui model
const RAIN_FACTOR = 0.78;
const EVENT_PROB = 0.03; // hari ramai mendadak (mis. nonton bareng)
const EVENT_FACTOR = 1.35;
const NOISE_SIGMA = 0.12; // gangguan acak harian

// Bobot jam datang pesanan untuk jam 08..23.
const HOURS = [8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23];
const HOUR_WEIGHTS = [2, 3, 4, 6, 8, 7, 5, 5, 6, 7, 8, 10, 11, 10, 8, 4];

// Blok waktu: 0 pagi (<11), 1 siang (<14), 2 sore (<18), 3 malam (>=18).
const blockOfHour = (h: number): number => (h < 11 ? 0 : h < 14 ? 1 : h < 18 ? 2 : 3);

type Category = 'kopi' | 'non-kopi' | 'makanan' | 'cemilan' | 'signature';
const CATEGORY_BASE: Record<Category, number> = { signature: 1.2, kopi: 1.0, 'non-kopi': 0.9, makanan: 0.9, cemilan: 0.8 };
// Kecenderungan tiap kategori per blok waktu [pagi, siang, sore, malam].
const CATEGORY_AFFINITY: Record<Category, number[]> = {
  kopi: [1.5, 0.7, 1.1, 1.2],
  signature: [1.0, 1.0, 1.2, 1.4],
  'non-kopi': [0.8, 1.3, 1.1, 1.0],
  makanan: [0.6, 1.8, 0.8, 1.3],
  cemilan: [0.7, 0.8, 1.5, 1.3],
};
const DRINKS: Category[] = ['kopi', 'non-kopi'];
const FOODS: Category[] = ['makanan', 'cemilan'];

const LINE_COUNTS = [1, 2, 3, 4, 5];
const LINE_WEIGHTS = [40, 35, 17, 6, 2];
const QUANTITIES = [1, 2, 3];
const QTY_WEIGHTS = [80, 17, 3];

const ORDER_TYPES = ['dine_in', 'takeaway', 'delivery'] as const;
const ORDER_TYPE_WEIGHTS = [65, 30, 5];
const PAYMENT_METHODS = ['cash', 'qris', 'transfer', 'debit'] as const;
const PAYMENT_WEIGHTS = [40, 42, 8, 10];
const CASH_ROUND_STEPS = [1000, 5000, 10000, 50000, 100000];
const CASH_ROUND_WEIGHTS = [10, 30, 25, 20, 15];

const CANCEL_PROB = 0.025;
const DISCOUNT_PROB = 0.04;
const TABLE_COUNT = 15;
const NAMED_CUSTOMER_PROB = 0.3;
const CUSTOMER_NAMES = [
  'Budi', 'Siti', 'Andi', 'Dewi', 'Rizky', 'Putri', 'Fajar', 'Nia', 'Agus', 'Sari',
  'Dimas', 'Rani', 'Hendra', 'Maya', 'Yoga', 'Lestari', 'Irfan', 'Wulan', 'Bayu', 'Tika',
];

// --- Argumen & pengaman -------------------------------------------------------------------

const args = process.argv.slice(2);
const hasFlag = (name: string): boolean => args.includes(`--${name}`);

const fail = (message: string): never => {
  console.error(`✗ ${message}`);
  process.exit(1);
};

const intArg = (name: string, fallback: number, min: number, max: number): number => {
  const raw = args.find((a) => a.startsWith(`--${name}=`));
  if (raw === undefined) return fallback;
  const value = Number(raw.slice(name.length + 3));
  if (!Number.isInteger(value) || value < min || value > max) {
    return fail(`--${name} harus bilangan bulat antara ${min} dan ${max}.`);
  }
  return value;
};

// --- Pembangkit acak yang bisa diulang (seed sama => data sama) ---------------------------

const mulberry32 = (seed: number) => {
  let a = seed | 0;
  return (): number => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

let rand: () => number = Math.random;
const chance = (p: number): boolean => rand() < p;
const randInt = (min: number, max: number): number => min + Math.floor(rand() * (max - min + 1));
const gaussian = (): number => {
  const u = Math.max(rand(), 1e-12);
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rand());
};
const pickIndex = (weights: number[]): number => {
  const total = weights.reduce((sum, w) => sum + w, 0);
  let r = rand() * total;
  for (let i = 0; i < weights.length; i++) {
    r -= weights[i];
    if (r <= 0) return i;
  }
  return weights.length - 1;
};
const hashString = (s: string): number => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
};

// --- Tanggal (kalender Asia/Jakarta, tanpa bergantung zona waktu komputer) ----------------

const addDays = (ymd: string, n: number): string => {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
};
const weekdayOf = (ymd: string): number => {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
};
const dayOfMonth = (ymd: string): number => Number(ymd.slice(8, 10));
const pad = (n: number, width = 2): string => String(n).padStart(width, '0');
const WEEKDAY_NAMES = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

// --- Tipe data ----------------------------------------------------------------------------

interface MenuRow {
  id: string;
  name: string;
  category: Category;
  price: number;
  cost_price: number;
  description: string;
  image: string;
  is_available: boolean;
  stock: number;
  popular: boolean;
}

interface Cashier {
  login_id: string | null;
  name: string;
}

interface OrderRowOut {
  orderNumber: string;
  customerName: string;
  tableNumber: string | null;
  orderType: (typeof ORDER_TYPES)[number];
  itemsJson: string;
  subtotal: number;
  tax: number;
  discount: number;
  total: number;
  paymentMethod: (typeof PAYMENT_METHODS)[number];
  amountPaid: number;
  change: number;
  status: 'completed' | 'cancelled';
  cashier: Cashier;
  createdAt: string;
  date: string;
  qtyByMenu: Array<{ name: string; quantity: number }>;
}

// --- Program utama ------------------------------------------------------------------------

const main = async (): Promise<void> => {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) fail('DATABASE_URL belum di-set (isi di file .env).');

  // Tampilkan hanya alamat database (tanpa user/password) dan tolak yang tidak lokal.
  let target = '';
  try {
    const url = new URL(connectionString!);
    target = `${url.hostname}:${url.port || '5432'}${url.pathname}`;
    if (!LOCAL_HOSTS.has(url.hostname) && !hasFlag('yes-remote')) {
      fail(`Database ${target} bukan database lokal. Kalau memang disengaja, tambahkan --yes-remote.`);
    }
  } catch {
    fail('DATABASE_URL tidak valid.');
  }
  if (process.env.NODE_ENV === 'production' && !hasFlag('force')) {
    fail('NODE_ENV=production. Tambahkan --force kalau memang disengaja.');
  }

  const clearOnly = hasFlag('clear');
  const days = intArg('days', 56, 7, 365);
  const seed = intArg('seed', 2026, 1, 2_147_483_647);
  rand = mulberry32(seed);

  const client = new pg.Client({ connectionString });
  await client.connect();

  try {
    console.log(`Database: ${target}`);

    const tables = await client.query<{ orders: string | null; menu: string | null }>(
      `SELECT to_regclass('public.orders') AS orders, to_regclass('public.menu_items') AS menu`
    );
    if (!tables.rows[0].orders || !tables.rows[0].menu) {
      fail('Tabel orders/menu_items belum ada. Jalankan `npm run init-db` dulu.');
    }

    if (clearOnly) {
      const removed = await client.query(`DELETE FROM orders WHERE order_number LIKE '${PREFIX}%'`);
      console.log(`✓ ${removed.rowCount ?? 0} pesanan simulasi dihapus. Data asli tidak disentuh.`);
      return;
    }

    // --- Baca data dari database ---
    const { rows: menus } = await client.query<MenuRow>(
      `SELECT id, name, category, price, cost_price, description, image, is_available, stock, popular
         FROM menu_items ORDER BY name ASC`
    );
    if (menus.length === 0) fail('Tabel menu_items kosong. Jalankan `npm run init-db` dulu.');

    const { rows: settings } = await client.query<{ tax_rate: string | null }>(
      `SELECT data->>'taxRate' AS tax_rate FROM store_settings WHERE id`
    );
    const taxRate = Number(settings[0]?.tax_rate ?? 0) || 0;

    let { rows: cashiers } = await client.query<Cashier>(
      `SELECT login_id, name FROM staff_accounts WHERE status = 'Aktif' AND login_id LIKE 'KSR-%' ORDER BY login_id`
    );
    if (cashiers.length === 0) {
      ({ rows: cashiers } = await client.query<Cashier>(
        `SELECT login_id, name FROM staff_accounts WHERE status = 'Aktif' ORDER BY login_id`
      ));
    }
    if (cashiers.length === 0) cashiers = [{ login_id: null, name: 'Kasir' }];

    const {
      rows: [{ today }],
    } = await client.query<{ today: string }>(
      `SELECT to_char((now() AT TIME ZONE '${TZ}')::date, 'YYYY-MM-DD') AS today`
    );
    const firstDate = addDays(today, -days);
    const lastDate = addDays(today, -1);

    // --- Bobot menu per blok waktu ---
    const blockWeights: number[][] = [0, 1, 2, 3].map((block) =>
      menus.map((m) => {
        const jitter = 0.8 + 0.45 * mulberry32(hashString(m.name))();
        const priceFactor = Math.min(1.6, Math.max(0.6, Math.sqrt(15000 / Math.max(m.price, 1000))));
        return CATEGORY_BASE[m.category] * CATEGORY_AFFINITY[m.category][block] * (m.popular ? 1.8 : 1) * priceFactor * jitter;
      })
    );

    const snapshot = (m: MenuRow) => ({
      id: m.id,
      name: m.name,
      category: m.category,
      price: m.price,
      costPrice: m.cost_price,
      description: m.description,
      image: m.image,
      isAvailable: m.is_available,
      stock: m.stock,
      popular: m.popular,
    });

    const buildItems = (block: number) => {
      const lines = LINE_COUNTS[pickIndex(LINE_WEIGHTS)];
      const used: number[] = [];
      for (let n = 0; n < lines; n++) {
        let candidates = menus.map((_, i) => i).filter((i) => !used.includes(i));
        if (candidates.length === 0) break;
        if (n > 0 && chance(0.6)) {
          const first = menus[used[0]].category;
          const wanted: Category[] = DRINKS.includes(first)
            ? FOODS
            : FOODS.includes(first)
              ? DRINKS
              : [...DRINKS, ...FOODS];
          const narrowed = candidates.filter((i) => wanted.includes(menus[i].category));
          if (narrowed.length > 0) candidates = narrowed;
        }
        used.push(candidates[pickIndex(candidates.map((i) => blockWeights[block][i]))]);
      }
      return used.map((i) => ({ menu: menus[i], quantity: QUANTITIES[pickIndex(QTY_WEIGHTS)] }));
    };

    // --- Bangkitkan pesanan per hari ---
    const orders: OrderRowOut[] = [];
    for (let i = 0; i < days; i++) {
      const date = addDays(firstDate, i);
      const dom = dayOfMonth(date);
      let mean = BASE_ORDERS_PER_DAY * WEEKDAY_FACTOR[weekdayOf(date)] * (1 + DAILY_GROWTH * i);
      if (dom >= 25 && dom <= 28) mean *= PAYDAY_FACTOR;
      if (dom <= 2) mean *= PAYDAY_FACTOR;
      if (chance(RAIN_PROB)) mean *= RAIN_FACTOR;
      if (chance(EVENT_PROB)) mean *= EVENT_FACTOR;
      const count = Math.max(10, Math.round(mean * Math.exp(NOISE_SIGMA * gaussian())));

      const slots = Array.from({ length: count }, () => ({
        hour: HOURS[pickIndex(HOUR_WEIGHTS)],
        minute: randInt(0, 59),
        second: randInt(0, 59),
      })).sort((a, b) => a.hour - b.hour || a.minute - b.minute || a.second - b.second);

      slots.forEach((slot, idx) => {
        const lines = buildItems(blockOfHour(slot.hour));
        const subtotal = lines.reduce((sum, l) => sum + l.menu.price * l.quantity, 0);
        const discount = chance(DISCOUNT_PROB)
          ? Math.min(subtotal, Math.max(1000, Math.round((subtotal * (0.05 + 0.05 * rand())) / 1000) * 1000))
          : 0;
        const tax = taxRate > 0 ? Math.round((subtotal - discount) * (taxRate / 100)) : 0;
        const total = Math.max(0, subtotal - discount + tax);

        const paymentMethod = PAYMENT_METHODS[pickIndex(PAYMENT_WEIGHTS)];
        let amountPaid = total;
        if (paymentMethod === 'cash') {
          const step = CASH_ROUND_STEPS[pickIndex(CASH_ROUND_WEIGHTS)];
          amountPaid = Math.max(total, Math.ceil(total / step) * step);
        }

        const orderType = ORDER_TYPES[pickIndex(ORDER_TYPE_WEIGHTS)];
        orders.push({
          orderNumber: `${PREFIX}${date.replace(/-/g, '')}-${pad(idx + 1, 3)}`,
          customerName: chance(NAMED_CUSTOMER_PROB) ? CUSTOMER_NAMES[randInt(0, CUSTOMER_NAMES.length - 1)] : 'Pelanggan',
          tableNumber: orderType === 'dine_in' ? String(randInt(1, TABLE_COUNT)) : null,
          orderType,
          itemsJson: JSON.stringify(lines.map((l) => ({ menuItem: snapshot(l.menu), quantity: l.quantity }))),
          subtotal,
          tax,
          discount,
          total,
          paymentMethod,
          amountPaid,
          change: amountPaid - total,
          status: chance(CANCEL_PROB) ? 'cancelled' : 'completed',
          cashier: cashiers[randInt(0, cashiers.length - 1)],
          createdAt: `${date}T${pad(slot.hour)}:${pad(slot.minute)}:${pad(slot.second)}${TZ_OFFSET}`,
          date,
          qtyByMenu: lines.map((l) => ({ name: l.menu.name, quantity: l.quantity })),
        });
      });
    }

    // --- Tulis ke database (satu transaksi) ---
    await client.query('BEGIN');
    try {
      const removed = await client.query(`DELETE FROM orders WHERE order_number LIKE '${PREFIX}%'`);

      for (let start = 0; start < orders.length; start += INSERT_BATCH) {
        const batch = orders.slice(start, start + INSERT_BATCH);
        const params: unknown[] = [];
        const tuples = batch.map((o, r) => {
          const b = r * 19;
          params.push(
            o.orderNumber, o.customerName, o.tableNumber, o.orderType, o.itemsJson,
            o.subtotal, o.tax, o.discount, o.total, o.paymentMethod, 'paid',
            o.amountPaid, o.change, o.status, NOTE, o.cashier.login_id, o.cashier.name,
            o.createdAt, o.createdAt
          );
          const p = (n: number) => `$${b + n}`;
          return `(${p(1)}, ${p(2)}, ${p(3)}, ${p(4)}, ${p(5)}::jsonb, ${p(6)}, ${p(7)}, ${p(8)}, ${p(9)}, ${p(10)}, ${p(11)}, ${p(12)}, ${p(13)}, ${p(14)}, ${p(15)}, ${p(16)}, ${p(17)}, ${p(18)}::timestamptz, ${p(19)}::timestamptz)`;
        });
        await client.query(
          `INSERT INTO orders (order_number, customer_name, table_number, order_type, items, subtotal, tax, discount, total,
                               payment_method, payment_status, amount_paid, change_amount, status, notes,
                               cashier_login_id, cashier_name, created_at, updated_at)
           VALUES ${tuples.join(', ')}`,
          params
        );
      }
      await client.query('COMMIT');
      if ((removed.rowCount ?? 0) > 0) console.log(`• ${removed.rowCount} pesanan simulasi lama diganti.`);
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      throw err;
    }

    // --- Ringkasan ---
    const active = orders.filter((o) => o.status === 'completed');
    const revenue = active.reduce((sum, o) => sum + o.total, 0);
    console.log('');
    console.log(`✓ ${orders.length} pesanan simulasi dibuat untuk ${days} hari (${firstDate} s/d ${lastDate}, ${TZ}).`);
    console.log(`  Selesai: ${active.length} | Dibatalkan: ${orders.length - active.length}`);
    console.log(`  Omzet (tidak termasuk batal): Rp ${revenue.toLocaleString('id-ID')} | rata-rata Rp ${Math.round(revenue / days).toLocaleString('id-ID')}/hari`);
    console.log(`  Pajak dipakai: ${taxRate}% | Kasir: ${cashiers.map((c) => c.name).join(', ')}`);

    const perWeekday = Array.from({ length: 7 }, () => ({ days: new Set<string>(), orders: 0 }));
    for (const o of orders) {
      const w = perWeekday[weekdayOf(o.date)];
      w.days.add(o.date);
      w.orders++;
    }
    console.log('  Rata-rata pesanan per hari: ' + perWeekday.map((w, i) => `${WEEKDAY_NAMES[i]} ${w.days.size ? Math.round(w.orders / w.days.size) : 0}`).join(' | '));

    const qty = new Map<string, number>();
    for (const o of active) for (const l of o.qtyByMenu) qty.set(l.name, (qty.get(l.name) ?? 0) + l.quantity);
    const top = [...qty.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
    console.log('  Menu terlaris: ' + top.map(([n, q]) => `${n} (${q})`).join(', '));

    const { rows: realRows } = await client.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM orders WHERE order_number NOT LIKE '${PREFIX}%'`
    );
    console.log(`  Pesanan asli yang sudah ada (tidak disentuh): ${realRows[0].n}`);
    console.log('');
    console.log('Stok menu dan stok bahan baku TIDAK diubah.');
    console.log('Hapus data simulasi kapan saja dengan: npm run seed-orders:clear');
  } finally {
    await client.end();
  }
};

main().catch((err) => {
  const code = (err as { code?: string } | null)?.code;
  const message =
    code === 'ECONNREFUSED'
      ? 'PostgreSQL tidak bisa dihubungi. Pastikan server database sudah jalan dan DATABASE_URL benar.'
      : err instanceof Error && err.message
        ? err.message
        : String(code ?? err);
  console.error('Gagal mengisi riwayat transaksi:', message);
  process.exit(1);
});