# Backend Warkop Wong Kito

Backend API untuk sistem manajemen Warkop Wong Kito (WKM). Service ini melayani autentikasi staf, pengelolaan menu dan stok, transaksi POS, akun kasir, absensi, pengaturan toko, notifikasi, serta ringkasan dashboard. Frontend Warkop Wong Kito memanggil endpoint di bawah prefix `/api`.

> Implementasi saat ini memakai PostgreSQL, sesi berbasis cookie `httpOnly`, dan hash password `scrypt`. Backend ini tidak memakai MySQL, JWT, atau bcrypt.

## Teknologi

| Area | Implementasi sesuai kode |
| --- | --- |
| Runtime | Node.js dengan ESM (`"type": "module"`), target TypeScript ES2022 dan resolusi `nodenext` |
| Bahasa | TypeScript `^7.0.2`, mode `strict`, tanpa emit (`tsc --noEmit`) |
| HTTP | Express `^5.3.0`, `cookie-parser` `^1.4.7`, `cors` `^2.8.6` |
| Database | PostgreSQL melalui `pg` `^8.23.1` |
| Password | `scrypt` bawaan `node:crypto`, format `scrypt$N$r$p$salt$hash` |
| Sesi | Token acak di cookie `wk_session`; hanya hash SHA-256 yang disimpan di tabel `staff_sessions` |
| Keamanan | Cookie `httpOnly`, `SameSite=Lax`, `Secure` saat `NODE_ENV=production`; CORS dan pemeriksaan `Origin` untuk request tulis |
| Tooling | `tsx` `^4.23.15` untuk menjalankan TypeScript, `@types/*` untuk tipe Node/Express/pg |
| Logging | Log terstruktur per request dengan header `X-Request-Id`; folder `logs/` dibuat saat runtime |

## Fitur yang tersedia

- **Authentication & session**: login/logout, profil akun, foto profil, ganti password, sesi tersimpan di database dan dapat dicabut.
- **Role-based access control**: role diturunkan dari prefix login ID (`OWN-` = Owner/`superadmin`, `KSR-` = Kasir), bukan dipilih saat login.
- **Menu management**: Owner mengelola menu; kasir hanya melihat menu yang tersedia.
- **Stock/inventory**: Owner mengelola stok bahan baku; staf login dapat melihatnya.
- **Orders/POS**: checkout menghitung harga, pajak, dan kembalian di server serta mengurangi stok menu dalam transaksi; status pesanan dapat diubah, pembatalan hanya oleh Owner. Halaman Riwayat memakai pencarian dan pagination di server atas seluruh pesanan yang sudah selesai/dibatalkan.
- **Team/staff**: Owner membuat, mengubah, menonaktifkan kasir, dan mereset password kasir.
- **Attendance**: check-in/check-out kasir, daftar absensi dengan pagination server-side dan filter, ringkasan rekap, koreksi Owner, dan riwayat koreksi/audit trail.
- **Dashboard & ringkasan**: penjualan hari ini, per jam, 7 hari terakhir, dan menu terlaris. Belum ada endpoint laporan terpisah.
- **Analisis AI (Owner)**: tren penjualan 7 hari terakhir yang sudah selesai, menu terlaris, perkiraan kebutuhan porsi menu 3 hari ke depan, saran pembelian bahan baku, dan prediksi permintaan 7 hari ke depan dari riwayat sampai 90 hari (pola hari dalam seminggu + exponential smoothing, diuji backtest terhadap rata-rata 7 hari). Dihitung langsung dari data pesanan dan stok, tanpa layanan AI eksternal. Catatan pengerjaannya ada di `CHANGELOG_wongkito-ai.md`.
- **Settings**: pengaturan toko untuk nota/POS dan endpoint publik berisi informasi toko minimum.
- **Notifications**: notifikasi dihitung dari data stok, menu, dan pesanan yang ada saat request diterima.

## Struktur folder

```text
backend-ikhsan/
├── src/
│   ├── controllers/     # Logika endpoint (request → response, tanpa SQL): auth, menu,
│   │                    # inventory, order, team, attendance, dashboard, ai-analysis,
│   │                    # settings, notification, health
│   ├── models/          # Semua query SQL ke PostgreSQL, dipisah per tabel/fitur
│   ├── services/        # Perhitungan analisis AI (penjualan, stok, prediksi permintaan) di atas data dari models
│   ├── middleware/      # Auth (requireSession, requireOwner), validasi data (validateBody,
│   │                    # validateQuery), error handler + 404, CSRF guard, request log
│   ├── validators/      # Aturan validasi body/query per fitur, dipakai middleware validasi
│   ├── routes/          # Router Express per fitur
│   ├── utils/           # session, password, access, HTTP, seed, logger, tipe, foto profil,
│   │                    # model prediksi permintaan (forecast-model)
│   ├── app.ts           # App Express: CORS, JSON, cookie, middleware global, route, error handler
│   ├── routes.ts        # Daftar semua route (/ dan /api/*)
│   ├── server.ts        # Menjalankan server (app.listen di PORT)
│   ├── db.ts            # Pool PostgreSQL dan helper transaksi
│   ├── initDb.ts        # Inisialisasi schema, migrasi, seed, akun Owner
│   └── seedOrderHistory.ts # Riwayat pesanan simulasi (SIM-) untuk analisis & prediksi
├── migrations/          # DDL absensi bersifat additive
├── CHANGELOG_wongkito-ai.md # Catatan pengerjaan fitur AI
├── logs/                # Output logger runtime (diabaikan Git)
├── .env.example         # Contoh konfigurasi lingkungan
├── package.json
├── tsconfig.json
└── test-logger.mjs      # Pengujian helper logger
```

## Prasyarat

- Node.js dan npm yang mendukung ESM serta target ES2022.
- PostgreSQL yang dapat diakses oleh aplikasi dan memiliki izin membuat tabel/index.
- Git untuk meng-clone repository.

Tidak diperlukan MySQL, JWT secret, atau bcrypt.

## Instalasi dan menjalankan server

1. Clone repository:

   ```bash
   git clone https://github.com/Dhoneew/wongkito-backend.git
   cd wongkito-backend
   ```

2. Install dependency:

   ```bash
   npm install
   ```

3. Buat file `.env` dari `.env.example`, lalu isi nilainya. Jangan commit `.env`.

   ```bash
   cp .env.example .env
   ```

   Variabel utama:

   ```text
   PORT=4000
   DATABASE_URL=
   FRONTEND_URL=http://localhost:3000
   ```

   - `PORT`: port Express, default `4000`.
   - `DATABASE_URL`: connection string PostgreSQL. Untuk hosted database yang memerlukan SSL, `.env.example` menunjukkan penggunaan `?sslmode=require`.
   - `FRONTEND_URL`: alamat frontend yang diizinkan CORS dan request tulis; dapat berisi beberapa URL dipisah koma.
   - Saat `NODE_ENV=production`, cookie sesi ditandai `Secure`.

4. Inisialisasi database:

   ```bash
   npm run init-db
   ```

5. Jalankan server:

   ```bash
   npm run dev
   ```

   Untuk menjalankan tanpa watch mode:

   ```bash
   npm run start
   ```

6. Cek server:

   ```bash
   curl http://localhost:4000/
   curl http://localhost:4000/api/health/db
   ```

## Database, schema, dan seed

`npm run init-db` melakukan hal berikut secara berurutan:

1. Membuat schema dasar dengan `CREATE TABLE IF NOT EXISTS`: akun dan sesi staf, menu, stok, pesanan, pengaturan toko, dan absensi.
2. Menjalankan `migrations/001_attendance_corrections.sql` sebagai satu sumber DDL koreksi absensi.
3. Mengisi menu, stok, dan pengaturan toko hanya jika tabelnya masih kosong, sehingga data yang sudah diubah Owner tidak ditimpa.
4. Membuat akun Owner `OWN-001` jika belum ada. Password sementara dicetak sekali saat pembuatan; pengguna harus menggantinya setelah login.

`npm run reset-owner` mereset password `OWN-001`, mencabut sesinya, lalu mencetak password sementara baru.

Migration absensi bersifat **additive dan idempotent**: hanya membuat tabel `attendance_corrections` dan index `attendance_corrections_attendance_id_idx` dengan `CREATE ... IF NOT EXISTS`. Migration tidak mengubah `attendance`, `staff_accounts`, atau tabel lama lainnya. Tidak tersedia file rollback/down migration.

## Scripts npm

| Script | Fungsi |
| --- | --- |
| `npm run dev` | Menjalankan server dengan `tsx watch` dan memuat `.env` jika ada |
| `npm run start` | Menjalankan server tanpa watch |
| `npm run init-db` | Menerapkan schema, migrasi, seed awal, dan memastikan akun Owner |
| `npm run seed-orders` | Mengisi riwayat pesanan simulasi (nomor `SIM-`, default 56 hari sampai kemarin; `-- --days=84`, `-- --seed=7`). Hanya untuk database lokal; stok tidak diubah |
| `npm run seed-orders:clear` | Menghapus semua pesanan simulasi `SIM-` |
| `npm run reset-owner` | Mereset password Owner dan mencabut sesi Owner |
| `npm run typecheck` | Menjalankan `tsc --noEmit` |
| `npm run test:logger` | Menguji helper logger dengan direktori sementara |

## Endpoint API

Base URL lokal adalah `http://localhost:4000`. Frontend memanggil endpoint dengan path `/api/...`; pada konfigurasi frontend, path tersebut diteruskan ke backend melalui `BACKEND_URL`.

### Auth

| Method | Endpoint | Akses | Catatan |
| --- | --- | --- | --- |
| `POST` | `/api/auth/login` | Publik | Login `OWN-xxx`/`KSR-xxx`, menetapkan cookie sesi |
| `POST` | `/api/auth/logout` | Publik, cookie opsional | Menghapus sesi dan cookie; `204` |
| `GET` | `/api/auth/me` | Publik, cookie opsional | Mengembalikan `{ user }` atau `{ user: null }` |
| `PATCH` | `/api/auth/me` | Login | Mengubah nama akun sendiri |
| `PATCH` | `/api/auth/me/avatar` | Login | `{ avatar: "data:image/...;base64,..." }` atau `{ avatar: null }`. Hanya JPEG/PNG/WebP yang isinya cocok, maks 120 KB; disimpan di `staff_accounts.avatar_url` |
| `POST` | `/api/auth/password` | Login | Mengubah password; sesi lain dicabut |

### Menu

| Method | Endpoint | Akses | Catatan |
| --- | --- | --- | --- |
| `GET` | `/api/menu` | Login | Owner melihat semua menu; kasir hanya menu tersedia |
| `POST` | `/api/menu` | Owner | Membuat menu |
| `PUT` | `/api/menu/:id` | Owner | Mengubah menu |
| `DELETE` | `/api/menu/:id` | Owner | Menghapus menu |

### Stock

| Method | Endpoint | Akses | Catatan |
| --- | --- | --- | --- |
| `GET` | `/api/stock` | Login | Daftar bahan baku |
| `POST` | `/api/stock` | Owner | Menambah bahan baku |
| `PUT` | `/api/stock/:id` | Owner | Mengubah bahan baku |

### Orders

| Method | Endpoint | Akses | Catatan |
| --- | --- | --- | --- |
| `GET` | `/api/orders` | Login | 500 pesanan terakhir |
| `GET` | `/api/orders/history?page=&q=` | Login | Halaman Riwayat: pesanan `completed`/`cancelled`, 5 per halaman, cari nomor pesanan/nama pelanggan; ikut mengirim total pesanan, jumlah selesai, dan omzet sesuai pencarian |
| `POST` | `/api/orders` | Login | Checkout POS; harga/pajak/kembalian dihitung server |
| `PATCH` | `/api/orders/:id` | Login | Ubah status; `cancelled` hanya Owner |

### Team

| Method | Endpoint | Akses | Catatan |
| --- | --- | --- | --- |
| `GET` | `/api/accounts` | Owner | Daftar akun kasir `KSR-xxx` |
| `POST` | `/api/accounts` | Owner | Membuat kasir; login ID dibuat otomatis |
| `PATCH` | `/api/accounts/:loginId` | Owner | Mengubah profil/status; status `Nonaktif` mencabut sesi |
| `POST` | `/api/accounts/:loginId/reset-password` | Owner | Membuat password sementara dan mencabut sesi |

### Attendance

| Method | Endpoint | Akses | Catatan |
| --- | --- | --- | --- |
| `GET` | `/api/attendance` | Login | Daftar absensi dengan pagination server-side; lihat subsection di bawah |
| `GET` | `/api/attendance/summary` | Login | Rekap dari seluruh data hasil filter, bukan halaman aktif |
| `GET` | `/api/attendance/today` | Login | Absensi hari ini milik sendiri atau `null` |
| `POST` | `/api/attendance/check-in` | Kasir | Check-in sekali per hari |
| `POST` | `/api/attendance/check-out` | Kasir | Menutup absensi hari ini |
| `GET` | `/api/attendance/:id/corrections` | Owner | Riwayat koreksi absensi |
| `PATCH` | `/api/attendance/:id/correct` | Owner | Koreksi absensi disertai audit trail |

#### Pagination dan filter absensi

`GET /api/attendance` menerima parameter berikut:

| Parameter | Default | Catatan |
| --- | --- | --- |
| `from` | 30 hari terakhir | Tanggal awal `YYYY-MM-DD`; harus valid dan tidak lebih besar dari `to` |
| `to` | hari ini (`Asia/Jakarta`) | Tanggal akhir `YYYY-MM-DD` |
| `page` | `1` | Halaman 1-based; harus `>= 1` |
| `limit` | `10` | Jumlah data per halaman; rentang `1..100` |
| `employee` | - | Filter nama karyawan atau login ID; **Owner only** |
| `status` | - | `Hadir` atau `Terlambat`; **Owner only** |

Owner melihat seluruh absensi yang lolos filter. Kasir hanya melihat absensinya sendiri: filter `login_id` diterapkan dari sesi dan tidak bisa diganti lewat query. Kasir yang mengirim `employee` atau `status` mendapat `403`.

Contoh request:

```text
GET /api/attendance?from=2026-11-01&to=2026-11-27&page=2&limit=10&employee=KSR-002&status=Hadir
```

Contoh response:

```json
{
  "attendance": [
    {
      "id": "att-0027",
      "loginId": "KSR-002",
      "staffName": "Sinta",
      "role": "Kasir",
      "date": "2026-11-20",
      "checkInTime": "07:05",
      "checkOutTime": "15:02",
      "durationMinutes": 477,
      "status": "Hadir"
    }
  ],
  "pagination": {
    "page": 2,
    "limit": 10,
    "total": 23,
    "totalPages": 3
  }
}
```

Objek `pagination` berisi `page`, `limit`, `total` (jumlah seluruh data yang lolos filter), dan `totalPages`. `totalPages` bernilai `0` jika tidak ada data. Urutan data adalah `work_date DESC`, `check_in DESC`, `id DESC` agar stabil antar halaman.

`GET /api/attendance/summary` memakai filter `from`, `to`, `employee`, dan `status` dengan aturan akses yang sama. Endpoint ini mengembalikan:

```json
{
  "summary": {
    "hadir": 8,
    "terlambat": 2,
    "total": 10
  }
}
```

Ringkasan dihitung dari **seluruh data hasil filter**, bukan dari 10 data halaman aktif. Kasir tetap hanya mendapat ringkasan absensinya sendiri.

### Dashboard

| Method | Endpoint | Akses | Catatan |
| --- | --- | --- | --- |
| `GET` | `/api/dashboard/summary` | Login | Ringkasan penjualan harian, per jam, 7 hari, dan menu terlaris |
| `POST` | `/api/dashboard/ai-analysis` | Owner | Analisis 7 hari terakhir yang sudah selesai (hari ini tidak dihitung): ringkasan, tren penjualan, menu terlaris, perkiraan porsi 3 hari, saran pembelian bahan baku, dan `forecast` (prediksi permintaan 7 hari ke depan beserta uji akurasinya; `null` kalau perhitungannya gagal). Hanya membaca data |

### Settings

| Method | Endpoint | Akses | Catatan |
| --- | --- | --- | --- |
| `GET` | `/api/settings/public` | Publik | Hanya nama, tagline, alamat, telepon, dan jam buka toko |
| `GET` | `/api/settings` | Login | Seluruh pengaturan toko |
| `PUT` | `/api/settings` | Owner | Mengganti pengaturan toko |

### Notifications

| Method | Endpoint | Akses | Catatan |
| --- | --- | --- | --- |
| `GET` | `/api/notifications` | Login | Notifikasi stok/menu/pesanan dihitung dari data saat ini |

### Public/system

| Method | Endpoint | Akses | Catatan |
| --- | --- | --- | --- |
| `GET` | `/` | Publik | Pesan bahwa backend berjalan |
| `GET` | `/api/health/db` | Publik | Memeriksa koneksi PostgreSQL |

Respons error berbentuk `{ "error": "pesan" }`. Status yang umum digunakan antara lain `400` (validasi), `401` (sesi habis), `403` (otorisasi), `404` (data/endpoint tidak ditemukan), `409` (konflik), `429` (rate limit), dan `503` (database belum siap). Setiap respons `/api` membawa header `X-Request-Id` dan `Cache-Control: no-store`.

## Absensi dan koreksi Owner

- Tanggal dan jam absensi memakai `Asia/Jakarta`. Check-in hanya sekali per hari; status hanya `Hadir` atau `Terlambat` dengan toleransi 15 menit setelah jam mulai shift yang tercantum pada akun kasir.
- Daftar absensi memakai pagination server-side dengan `page` dan `limit` (default 10, maksimal 100); sorting memakai `work_date DESC`, `check_in DESC`, `id DESC` agar stabil antar halaman.
- `GET /api/attendance/summary` menghitung `hadir`, `terlambat`, dan `total` dari seluruh data hasil filter, sehingga rekap tidak terpotong oleh halaman aktif.
- Owner tidak dapat melakukan check-in/check-out; endpoint tersebut mengembalikan `403` untuk selain kasir.
- Check-out memakai `UPDATE ... WHERE check_out IS NULL RETURNING` sehingga permintaan ganda tidak bisa menutup absensi dua kali.
- Koreksi Owner (`PATCH /api/attendance/:id/correct`) berjalan dalam satu transaksi: baris absensi dikunci, snapshot `before` diambil, data diperbarui, snapshot `after` disimpan, lalu baris audit ditulis ke `attendance_corrections`.
- Koreksi mensyaratkan minimal satu field (`checkInTime`, `checkOutTime`, atau `status`), alasan 1–500 karakter, format waktu `HH:mm` 24 jam, status `Hadir`/`Terlambat`, dan check-out tidak lebih awal dari check-in. Waktu koreksi dipetakan ke tanggal absensi yang bersangkutan dengan offset `+07:00`.
- `GET /api/attendance/:id/corrections` hanya membaca audit trail; tidak ada endpoint untuk menghapus atau mengubah riwayat koreksi.

## Integrasi frontend

Backend ini dipakai oleh frontend Warkop Wong Kito (Next.js). Berdasarkan konfigurasi pada repository frontend, request `/api/*` diteruskan ke backend melalui variabel `BACKEND_URL`, sementara backend mengizinkan origin frontend melalui `FRONTEND_URL`.

Branch backend yang saat ini digunakan untuk integrasi adalah **`ikhsan`**. README ini tidak menyatakan bahwa branch tersebut telah di-merge ke `main`.

## Keterbatasan yang diketahui

- Belum ada endpoint laporan terpisah; data laporan berasal dari `GET /api/dashboard/summary`.
- Notifikasi bersifat computation-on-read dan hanya tersedia via `GET /api/notifications`; tidak ada penyimpanan notifikasi, websocket, atau push.
- Rate limiter login/ganti password berupa memori per proses server, sehingga hitungan tidak bersamaan jika dijalankan pada beberapa instance.
- Status absensi hanya `Hadir`/`Terlambat`; check-in dan check-out ditujukan untuk tanggal kerja `Asia/Jakarta` yang sama. Koreksi waktu tidak dirancang untuk shift lintas tengah malam.
- Migration absensi tidak menyediakan script rollback/down; perubahan bersifat additive dan idempotent.
- `npm run init-db` hanya mengisi tabel yang kosong dan tidak menimpa data yang sudah ada.
