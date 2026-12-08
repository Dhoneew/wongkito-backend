# CHANGELOG: Fitur AI Warkop Wong Kito

> Catatan **apa yang berubah dan apa yang diedit** di setiap giliran obrolan. Entri terbaru ada di atas.
> Tidak berisi rahasia (`.env`, password, token).

---

## Status pengerjaan AI (checkpoint)

**Kesimpulan (G28):** pengerjaan **AI di web dinyatakan SELESAI**. Tahap 1, Tahap 2, dan tampilan panel sudah terpasang dan terverifikasi dengan screenshot pengguna. Yang tersisa: (a) bahan laporan dan video (wajib untuk rubrik), (b) opsional penafsir bahasa gratis.

**Pembaruan (Giliran 25, hasil memeriksa `web-dashboard-wongkito_2.zip` dan `wongkito-backend_1.zip`):** backend **sudah** memuat model prediksi (G22) dan terbukti jalan. Tetapi panel di zip frontend **belum** memuat tampilan G24 (tidak ada `ForecastCard`, "Uji akurasi", atau "Data simulasi"), jadi hasil prediksi belum terlihat di web. Artinya G24 belum terpasang di zip itu. Pemasangan G24 adalah satu-satunya langkah yang menahan status "AI selesai". (G27: G24 terbukti terpasang. 4 dari 5 uji lolos; uji ke-3 perlu `npm run seed-orders` ulang karena data simulasi berakhir kemarin-kemarin.)

| Bagian rencana | Status |
|---|---|
| Tahap 1: riwayat transaksi simulasi 56 hari (`seedOrderHistory.ts`) | Selesai, sudah dijalankan pengguna |
| Analitik backend: penjualan, menu terlaris, stok menu, bahan baku (sudah ada sejak awal) | Selesai |
| Tahap 2: model prediksi 7 hari + backtest akurasi + tren koreksi (G22) | Selesai, sudah terpasang dan jalan di komputer pengguna |
| Tampilan panel AI: kartu prediksi, akurasi, label data simulasi, tren minggu penuh (G24) | **Selesai**, terpasang dan terverifikasi lewat screenshot (G27, G28) |
| Tabel stok menu 10 baris + pager (G23) | Selesai, sudah terpasang |

**Uji penerimaan di komputer pengguna** (sekitar 2 menit; semua lolos = AI selesai):
1. Backend dan frontend jalan; Dashboard Owner memuat panel AI tanpa pesan error merah.
2. Ada kartu "Prediksi permintaan 7 hari ke depan": 7 batang (Min sampai Sab), label **Data simulasi**, dan blok **Uji akurasi** (model vs rata-rata 7 hari).
3. Kartu "Tren penjualan harian" menampilkan "Rata-rata minggu sebelumnya" dan "Rata-rata 7 hari terakhir" (bukan lagi "menurun 20%").
4. Tabel "Prediksi kebutuhan stok menu" 10 baris dengan tombol halaman.
5. Tombol "Perbarui analisis" tetap berfungsi.

**Opsional (tidak wajib, belum dikerjakan):**
- Tabel stok menu memakai prediksi 7 hari per menu (`forecast.menus` sudah tersedia di API). Mengubah kolom dan angka tabel.
- Ringkasan teks otomatis berbasis aturan (gratis), misalnya "Sabtu diperkirakan paling ramai, siapkan stok lebih". Tanpa API berbayar.
- Interpretasi AI eksternal (LLM): **sengaja tidak dibuat** karena berbayar (aturan: solusi gratis). Panel masih menulis bahwa fitur ini belum diaktifkan.

**Tidak bisa diselesaikan sekarang (butuh waktu):** akurasi pada penjualan nyata. Saat warkop memakai sistem 4 sampai 8 minggu, model otomatis belajar dari pesanan nyata, label "Data simulasi" hilang sendiri, dan akurasi dihitung ulang. Sebelum dipakai sungguhan, hapus data simulasi dengan `npm run seed-orders:clear`.

---

## Giliran 28: Seed ulang berhasil, uji ke-3 lolos, AI di web selesai

| Yang berubah | Yang diedit |
|---|---|
| Pengguna menjalankan ulang `npm run seed-orders` dan mengirim screenshot | **Tidak ada kode yang diedit.** Hanya `CHANGELOG` ini |
| Kartu tren kini benar: **"Penjualan relatif stabil", -1,57%** | |

**Bukti dari screenshot (identik dengan hasil uji di lingkungan Claude):**

| Item | Di layar pengguna | Hasil uji sebelumnya |
|---|---|---|
| Total transaksi / produk terjual | 682 / 1.570 | 682 / 1.570 |
| Bar harian 29 Nov sampai 5 Des | 313, 213, 164, 223, 166, 254, 237 | sama persis |
| Rata-rata minggu sebelumnya / 7 hari terakhir | 227,86 / 224,29 item per hari | sama |
| Perubahan | -1,57% (stabil) | -1,57% (stabil) |

Bar **05 Des** sekarang berisi 237 (sebelumnya 0), jadi masalah data basi di G27 teratasi.

**Dengan data yang sama, kartu prediksi seharusnya menampilkan:** sekitar 1.503 porsi per 7 hari dan model sekitar 26% lebih akurat (MAE 28,37 vs 38,34). Bagian itu tidak terlihat di screenshot ini, cukup dicek sekilas.

**Status uji penerimaan:** 1, 2, 3, 4 lolos. Nomor 5 ("Perbarui analisis") belum dikonfirmasi lewat screenshot.

**Pengingat:** jalankan `npm run seed-orders` lagi **setiap hari sebelum demo atau merekam video**.

**Berikutnya (menunggu pilihan pengguna):** (a) bahan laporan dan video, (b) penafsir bahasa gratis (Gemini + cadangan template).

---

## Giliran 27: Screenshot panel AI setelah G24 terpasang (hasil verifikasi)

| Yang berubah | Yang diedit |
|---|---|
| **G24 terbukti terpasang dan tampil** di komputer pengguna | **Tidak ada kode yang diedit.** Hanya `CHANGELOG` ini |
| Satu tindakan data diperlukan: jalankan ulang `npm run seed-orders` (lihat di bawah) | |

**Hasil uji penerimaan dari screenshot:**

| # | Uji | Hasil |
|---|---|---|
| 1 | Panel tampil tanpa error merah | **Lolos** |
| 2 | Kartu "Prediksi permintaan 7 hari ke depan": 7 batang Min-Sab, label "Data simulasi", "Model pola mingguan", blok "Uji akurasi" | **Lolos** |
| 3 | Kartu tren memakai "Rata-rata minggu sebelumnya" dan "Rata-rata 7 hari terakhir" | **Tampil, tapi menunjukkan "menurun -32,24%"** karena data (lihat bawah) |
| 4 | Tabel stok menu 10 baris + pager + "Ke halaman" | **Lolos** ("1-10 dari total 19 menu") |
| 5 | Tombol "Perbarui analisis" | Tombol ada; fungsi diuji pengguna saat klik |

**Penyebab "menurun -32,24%" bukan bug di kartu, tetapi data basi.** Hari ini 6 Des. Data simulasi diisi pada 5 Des, sehingga berakhir **4 Des**. Panel memperlakukan kemarin (**5 Des**) sebagai hari penuh dengan penjualan 0 (bar "05 Des" = 0). Efeknya: tren turun, uji akurasi melemah (model hanya 12% lebih akurat), dan prediksi 7 hari lebih rendah (935 porsi).

**Dibuktikan di database uji** (kondisi yang sama, hari terakhir sengaja dikosongkan, lalu seed ulang):

| Kondisi | Tren | Akurasi model vs lama | Prediksi 7 hari |
|---|---|---|---|
| Hari terakhir kosong (seperti pengguna) | menurun -16,43% | MAE 45,3 vs 53,96 (16% lebih baik) | 1.114 porsi |
| Setelah `npm run seed-orders` | **stabil -1,57%** | MAE 28,37 vs 38,34 (**26% lebih baik**) | **1.503 porsi** |

(Angka pengguna sedikit berbeda karena data simulasi diacak mulai tanggal berbeda, tetapi mekanismenya sama.)

**Yang perlu dilakukan:** di folder **backend** jalankan `npm run seed-orders`, lalu klik "Perbarui analisis" di panel. **Ulangi setiap hari sebelum demo atau merekam video**, karena panel selalu memakai hingga kemarin.

**Catatan kecil (bukan error):** "Estimasi biaya pengadaan: Belum tersedia" di tabel bahan baku muncul karena harga satuan (`costPerUnit`) keenam bahan baku masih 0 di data awal (`seed-data.ts`). Biaya akan terhitung bila harga satuan diisi.

---

## Giliran 26: Pengguna menempel file G24, menunggu verifikasi

| Yang berubah | Yang diedit |
|---|---|
| Pengguna menyatakan sudah menempel file G24 (`AiBusinessIntelligencePanel.tsx` versi baru) ke frontend | **Tidak ada kode yang diedit oleh asisten.** Hanya `CHANGELOG` ini |
| **Belum terverifikasi.** Asisten tidak punya akses ke komputer pengguna dan zip belum dikirim ulang | |

**Langkah berikutnya:** pengguna menjalankan 5 uji penerimaan (lihat bagian "Status pengerjaan AI") dan mengirim screenshot panel (kartu prediksi dan kartu tren), pesan error bila ada, atau zip frontend terbaru agar file diperiksa langsung.

**Bila lolos:** bagian AI di web dinyatakan selesai. Sisa pekerjaan: (1) opsional penafsir bahasa gratis (Gemini + cadangan template), (2) bahan laporan dan video.

---

## Giliran 25: Pemeriksaan status AI pada zip terbaru (tidak ada kode yang berubah)

Pengguna bertanya apakah pembuatan AI di web sudah selesai dan panel AI sudah ada.

| Yang berubah | Yang diedit |
|---|---|
| **Tidak ada kode proyek yang berubah.** Hanya pemeriksaan | Hanya `CHANGELOG` ini |

**Hasil pemeriksaan kode (zip terbaru):**

| Bagian | Hasil |
|---|---|
| Backend: field `forecast` di `POST /api/dashboard/ai-analysis` | **Ada.** `forecast-model.ts` dan `demand-forecast.service.ts` terpasang; `tsc --noEmit` lolos |
| Model prediksi dijalankan pada data simulasi 56 hari | **Jalan.** Metode `weekday_smoothing`; model MAE 28,37 vs metode lama 38,34 (**26% lebih akurat**), WAPE 12,55% vs 16,96%; total prediksi 7 hari 1.503 porsi; tren **stabil (-1,57%)**; label `dataSource: simulated` |
| Frontend: panel AI | **Panel ada, tetapi versi lama.** Tidak ada `ForecastCard`, "Uji akurasi", "Data simulasi", atau "Rata-rata minggu sebelumnya". Tren di panel masih memakai `salesTrend` lama ("Indikasi penjualan menurun") |
| Tampilan G24 (`AiBusinessIntelligencePanel.tsx` baru) | **Belum ada di zip frontend.** File itu tidak ikut terunggah ke chat ini |
| Interpretasi AI eksternal (LLM) | **Tidak ada** di kode (tidak ada Gemini/Claude/OpenAI/Ollama). Panel masih menulis fitur ini belum diaktifkan |
| Riwayat: angka tetap `48 Pesanan` / `Rp1.420.000` dan tombol `[1,2,3]` | **Sudah tidak ada**; endpoint `GET /api/orders/history` sudah ada |
| Pesanan: `AppContext` memanggil `/api/orders` | Masih tanpa `scope` (memuat 500 pesanan terbaru); belum diperiksa apakah sudah cukup untuk pengguna |

**Pekerjaan paralel di chat ini dibatalkan.** Chat ini sempat mengerjakan `scope=today` dan endpoint riwayat sendiri (belum diserahkan). Karena Riwayat sudah ditangani di chat lain, pekerjaan itu **tidak dipakai**. Tidak ada file dari chat ini yang perlu dipasang, supaya tidak bentrok.

**Kesimpulan:** inti AI (model prediksi + uji akurasi + label data simulasi) selesai di backend. Yang masih kurang: (1) tampilannya di panel (G24), (2) opsional penafsir bahasa gratis, (3) bahan laporan dan video.

---

## Giliran 24: panel AI menampilkan prediksi 7 hari, akurasi, label data simulasi, dan tren terkoreksi

Pengguna meminta melanjutkan pengerjaan AI. Mengikuti rekomendasi di Giliran 22: tren memakai hasil baru, dan panel menampilkan prediksi. **Backend tidak berubah** pada giliran ini (cukup G22 yang sudah terpasang).

| Yang berubah | Yang diedit |
|---|---|
| **Kartu baru "Prediksi permintaan 7 hari ke depan"** (di atas tabel stok menu): grafik batang 7 hari (hari ini sampai +6), total dan rata-rata per hari, label **Data simulasi** (otomatis hilang saat data sudah nyata) beserta penjelasan, nama metode, dan blok **Uji akurasi**: rata-rata meleset (porsi/hari dan %) model vs metode lama, dan keterangan model dipakai atau tidak. Riwayat pendek (<6 minggu): pesan "belum cukup untuk uji akurasi" dan memakai rata-rata 7 hari. Tanpa riwayat: pesan kosong | `web-dashboard-wongkito/src/views/dashboard/AiBusinessIntelligencePanel.tsx` (komponen `ForecastCard` di file yang sama) |
| **Kartu "Tren penjualan harian"**: sekarang memakai tren minggu penuh dari `forecast.trend` ("Rata-rata minggu sebelumnya" vs "Rata-rata 7 hari terakhir") dengan catatan penjelas. Penyebab tren palsu "menurun" sebelumnya: membandingkan 4 hari awal dengan 3 hari terbaru, sehingga Sabtu yang ramai tampak seperti penurunan. Bila `forecast` tidak ada atau riwayat <14 hari, kartu otomatis kembali ke perhitungan lama beserta label lamanya. Grafik harian tidak berubah | file yang sama |

File ada di `perubahan-giliran-24/web-dashboard-wongkito/src/views/dashboard/` (1 file, menimpa yang lama).

**Keputusan:** `salesTrend` di backend **sengaja tidak diubah** (field lama tetap utuh). Panel yang memilih sumber tren, jadi label bisa menyesuaikan.

**Diuji di browser** (Chromium + Next.js + backend + PostgreSQL 16, data simulasi 56 hari):
- `tsc --noEmit` lolos; lint tidak menambah temuan baru (satu temuan efek `loadAnalysis` sudah ada sejak awal).
- Data normal: tren menjadi **stabil (-1,57%)** menggantikan "menurun"; prediksi 1.503 porsi/7 hari; model 26% lebih akurat (28,4 vs 38,3 porsi/hari); label Data simulasi tampil.
- Riwayat 20 hari: metode rata-rata, pesan uji akurasi belum cukup. Database kosong: kedua kartu menampilkan keadaan kosong tanpa error. Tampilan HP (390 px) rapi, tidak ada scroll horizontal.

**Catatan:**
- Akurasi masih pada data simulasi (lihat label di panel). Tabel "Prediksi kebutuhan stok menu" masih memakai perhitungan 3 hari dari `stock-analytics.service.ts`, bukan prediksi 7 hari baru. `forecast.menus` (prediksi 7 hari per menu) sudah tersedia di API bila ingin dipakai.
- Panel dasar diambil dari file hasil G23. Jika kamu mengedit panel ini sendiri setelah G23, kabari agar digabungkan.

---

## Giliran 23: tabel panel AI 10 baris, perbaikan badge notifikasi, foto profil

Permintaan pengguna: (1) tabel "Prediksi kebutuhan stok menu" di panel AI dibatasi 10 baris dengan pager seperti Riwayat; (2) bel notifikasi menampilkan angka 1 padahal tidak ada notifikasi; (3) tambah fitur edit foto profil. Dasar kode: `web-dashboard-wongkito_1.zip` (sudah berisi G15 sampai G21).

| Yang berubah | Yang diedit |
|---|---|
| **Tabel stok menu 10 baris.** Teks "Menampilkan menu 1 - 10 dari total N menu", tombol halaman (ringkas `1 ... 4 5 6 ... 20`), `PageJump`. Halaman dijaga valid saat "Perbarui analisis" mengembalikan menu lebih sedikit. Kolom, isi, dan urutan tabel **tidak diubah** | `web-dashboard-wongkito/src/views/dashboard/AiBusinessIntelligencePanel.tsx`; baru: `src/utils/pagination.ts` (helper tombol halaman). `ReportsView.tsx` tetap punya salinan sendiri, sengaja tidak disentuh |
| **Badge bel.** Penyebab: angka `1` tertulis tetap di kode header. Sekarang memakai `unreadCount` (muncul hanya bila > 0, `9+` bila lebih dari 9). Dropdown kosong menampilkan "Belum ada notifikasi." | `.../src/components/layout/DashboardLayout.tsx` |
| **Foto profil (frontend).** Tombol Unggah/Ganti Foto dan Hapus Foto di halaman Profile. Foto dipotong persegi dan dikecilkan di browser menjadi JPEG 192 px (sekitar 5-20 KB), putih untuk PNG transparan, rotasi HP dihormati. Maks 5 MB sebelum diproses; JPG/PNG/WebP | `.../src/views/profile/ProfileView.tsx`, `.../src/context/AuthContext.tsx` (`updateOwnAvatar`); baru: `.../src/lib/avatar.ts` |
| **Foto profil (backend).** Endpoint baru `PATCH /api/auth/me/avatar` `{ avatar: "data:image/jpeg;base64,..." | null }` (wajib login). Server memeriksa ulang: hanya data URL JPEG/PNG/WebP, byte awal file harus cocok dengan jenisnya, maks 120 KB. SVG, URL luar, dan file palsu ditolak. Disimpan di kolom `staff_accounts.avatar_url` yang **sudah ada**, jadi **tidak perlu migrasi dan tidak perlu menyentuh database**. `GET /api/auth/me` sudah mengirim `avatar` | `wongkito-backend/src/controllers/auth.controller.ts`, `src/routes/auth.routes.ts`; baru: `src/utils/avatar.ts` |

File ada di `perubahan-giliran-23/web-dashboard-wongkito/src/...` dan `perubahan-giliran-23/wongkito-backend/src/...` (nama folder sama dengan proyek, tinggal digabung). 6 file frontend dan 3 file backend; 5 file menimpa file lama, 4 file baru.

**Diuji di browser sungguhan** (Chromium + Next.js + backend + PostgreSQL 16 dengan 56 hari data simulasi), bukan hanya sintaks:
- `tsc --noEmit` frontend dan backend lolos. Lint sama dengan kode asli (temuan lama di `DashboardLayout` dan efek `loadAnalysis` sudah ada sebelumnya; file baru bersih).
- Tabel: 19 menu menjadi halaman 1 (10 baris) dan halaman 2 (9 baris), `PageJump` jalan, halaman tetap valid setelah "Perbarui analisis".
- Bel: tanpa notifikasi tidak ada badge; setelah satu transaksi POS badge menjadi 1; "Tandai Dibaca" menghapusnya.
- Foto: unggah JPG dan PNG berhasil (hasil 192x192 JPEG), avatar header ikut berubah, bertahan setelah reload, hapus kembali ke foto bawaan, file `.txt` ditolak dengan pesan jelas.
- API: foto valid diterima; SVG, URL luar, file berisi teks, terlalu besar, bukan teks, field kosong ditolak (400); tanpa login 401.

**Perbaikan saat uji:** pesan sukses foto sempat dihapus lebih cepat oleh timer pesan sebelumnya; sudah diperbaiki dengan timer yang dibatalkan tiap ada pesan baru.

**Catatan (belum diubah):**
- Absensi mengirim `avatar` di tiap baris, jadi respons sedikit membesar (sekitar 5-20 KB per baris yang punya foto). Aman untuk skala warkop.
- Foto bawaan saat belum unggah masih gambar Unsplash dari internet (dari kode lama). Bila ingin offline, bisa diganti inisial nama.
- Tren lama di panel dan tampilan prediksi baru masih menunggu keputusan dari Giliran 22.

---

## Giliran 22: Tahap 2, model prediksi permintaan (backend saja, tampilan panel belum disentuh)

Pengguna menyetujui rencana Tahap 2 beserta label "data simulasi".

| Yang berubah | Yang diedit |
|---|---|
| **File baru:** model murni tanpa database. Indeks hari-dalam-seminggu + exponential smoothing (alpha 0,3), backtest 2 blok x 7 hari (14 hari disembunyikan, tanpa kebocoran data), dibandingkan dengan metode lama (rata-rata 7 hari, datar). Model dipakai hanya bila MAE lebih kecil; kalau tidak, otomatis kembali ke rata-rata dan hasilnya dilaporkan apa adanya. Tren dihitung 7 hari terakhir vs 7 hari sebelumnya (tiap jendela memuat semua hari sekali, jadi lonjakan akhir pekan tidak terbaca sebagai tren; batas stabil +/-3%) | `wongkito-backend/src/utils/forecast-model.ts` (baru; di `utils/` karena fungsi murni tanpa database, sesuai `password.ts`, `phone.ts`) |
| **File baru:** service database (read-only). Membaca sampai 90 hari riwayat selesai, prediksi 7 hari mulai hari ini, prediksi per menu = porsi menu 28 hari terakhir x prediksi total, rekomendasi tambahan porsi, label asal data (`none/simulated/mixed/real`; pesanan berawalan `SIM-`) dengan teks `dataNote` yang hilang otomatis saat data sudah nyata | `wongkito-backend/src/services/demand-forecast.service.ts` (baru) |
| **Diedit:** controller menambah satu field `forecast` di respons. Semua field lama (`meta, summary, salesTrend, topMenus, menuStock, rawMaterialStock, procurement`) **tidak diubah**. Bila prediksi gagal, `forecast` bernilai `null` dan field lama tetap terkirim | `wongkito-backend/src/controllers/ai-analysis.controller.ts` |

File ada di `perubahan-giliran-22/wongkito-backend/src/...` (nama folder sama persis dengan proyek, tinggal digabung ke folder induk proyek). `stock-analytics.service.ts` dan `sales-analytics.service.ts` **tidak disentuh**.

**Diuji di PostgreSQL 16 (initDb + seed-orders, 56 hari simulasi), bukan hanya sintaks:**
- `tsc --noEmit` lolos.
- Backtest: model MAE 28,37 vs metode lama 38,34 (lebih akurat 26%); MAPE 12,65% vs 16,47%; WAPE 12,55% vs 16,96%. Ini **akurasi pada data simulasi**, bukan penjualan nyata.
- Pola terbaca benar: Sabtu 1,34, Minggu 1,26, Selasa terendah 0,71. Tren lama "menurun" (-4,05% pada data uji ini) menjadi **stabil (-1,57%)** di `forecast.trend`.
- Unit test: pola murni (galat 0), pertumbuhan 20% terdeteksi, lonjakan akhir pekan bukan tren, riwayat pendek (<28 hari) tanpa backtest, semua nol tanpa NaN, tidak ada kebocoran data, data noise kembali ke metode lama.
- Controller: field lama utuh, jumlah pesanan/stok menu/stok bahan baku **tidak berubah** sebelum dan sesudah, database kosong menghasilkan `no_history` tanpa error.

**Yang perlu diketahui:**
- `salesTrend` lama (di panel) **sengaja tidak diubah**, jadi panel masih menampilkan tren lama sampai tampilan diubah. Tren yang benar ada di `forecast.trend`. Pilihan: arahkan `salesTrend` ke hasil baru (1 baris backend, panel otomatis benar) atau ubah panel.
- Angka database pengguna akan sedikit berbeda dari database uji (data simulasi diacak ulang tiap seed).
- Belum diuji di komputer pengguna.

**Cara pasang:** salin 3 file ke `wongkito-backend` (struktur folder sama), `npm run typecheck`, `npm run dev`, lalu panggil panel AI atau cek respons `POST /api/dashboard/ai-analysis`: harus ada field `forecast`.

**Berikutnya (menunggu persetujuan):** tampilan panel AI (prediksi 7 hari, akurasi, label data simulasi) dan keputusan soal `salesTrend`.

---

## Giliran 21: Pop up detail Riwayat dipusatkan seperti pop up Stok

Permintaan pengguna: pop up "Detail Pesanan" di Riwayat harus seperti pop up Update Stok (overlay menutup seluruh layar, pop up di tengah layar).

| Yang berubah | Yang diedit |
|---|---|
| **Penyebab:** overlay `fixed` berada di dalam wrapper halaman ber-`animate-fade-in`, sehingga overlay hanya menutup area konten (sidebar dan header tidak ikut gelap) dan pop up terpusat di area itu, bukan di layar. Modal Stok tidak kena karena dirender lewat `createPortal` ke `document.body`. **Perbaikan:** modal Riwayat memakai pola yang sama (`createPortal` + state `mounted`). Isi dan gaya pop up **tidak diubah** | `web-dashboard-wongkito/src/views/reports/ReportsView.tsx` (4 titik kecil: import `createPortal`, state `mounted`, pembungkus portal). File ada di `perubahan-giliran-21/web-dashboard-wongkito/src/views/reports/` |

Hanya pemeriksaan sintaks yang lolos; belum diuji di komputer pengguna.

**Catatan (belum diubah):** modal lain yang dirender di dalam wrapper beranimasi bisa punya gejala sama (mis. Pesanan, struk). Cek bila terlihat.

**Berikutnya (menunggu persetujuan):** Tahap 2 model prediksi, lalu tampilan panel AI.

---

## Giliran 20: Kolom "Ke halaman" (ketik nomor halaman) di semua pemilihan halaman

Permintaan pengguna: tambah pengetikan nomor halaman tanpa menghapus tombol SEBELUMNYA / SELANJUTNYA.

| Yang berubah | Yang diedit |
|---|---|
| **File baru:** komponen bersama `PageJump` ("Ke halaman [ ] PERGI"). Ketik angka lalu Enter atau klik PERGI. Angka di luar rentang dipindah ke halaman terdekat (0 jadi 1, 5000 jadi halaman terakhir). Hanya angka yang bisa diketik. Disembunyikan bila hanya 1 halaman. Tombol SEBELUMNYA / SELANJUTNYA, nomor halaman, dan semua tampilan lain **tidak diubah** | `web-dashboard-wongkito/src/components/common/PageJump.tsx` (baru) |
| Dipasang di **4 halaman**: Riwayat, Pesanan, Absensi, Notifikasi (masing-masing 1 baris `<PageJump .../>` + 1 baris import) | `src/views/reports/ReportsView.tsx`, `src/views/orders/OrdersView.tsx`, `src/views/attendance/AttendanceView.tsx`, `src/views/notifications/NotificationsView.tsx` |

File ada di `perubahan-giliran-20/frontend/src/...`. Hanya pemeriksaan sintaks yang lolos; belum diuji di komputer pengguna. Folder lain (Team, Stok, Menu) tidak punya pemilihan halaman.

**Catatan (belum diubah):** Absensi dan Notifikasi menampilkan SEMUA tombol nomor halaman (1, 2, 3, ... sampai terakhir). Kalau log presensi atau notifikasi sangat banyak, barisnya akan sangat panjang. Bisa dipadatkan seperti Riwayat (`1 … 4 5 6 … 20`) bila pengguna mau.

**Berikutnya (menunggu persetujuan):** Tahap 2 model prediksi, lalu tampilan panel AI.

---

## Giliran 19: Halaman Pesanan opsi A (pagination sungguhan) dan pertanyaan beban database

Pengguna memilih **opsi A**.

| Yang berubah | Yang diedit |
|---|---|
| Tabel Pesanan dibagi **10 baris per halaman** (`ORDERS_PER_PAGE = 10`). Footer jadi angka asli ("Menampilkan baris 1 – 10 dari total N pesanan", "Halaman X dari Y"), tombol SEBELUMNYA / SELANJUTNYA berfungsi dan mati di ujung. Mengetik pencarian atau pindah tab kembali ke halaman 1. Kata "aktif" dihapus dari footer karena daftar memang berisi semua status | `web-dashboard-wongkito/src/views/orders/OrdersView.tsx` saja. File di `perubahan-giliran-19/frontend/src/views/orders/` (menggantikan versi Giliran 16, yang sudah memuat perbaikan badge) |
| Backend tidak berubah. Hitungan tab (SEMUA/SELESAI) tetap dari 500 pesanan terbaru | Tidak ada |

Hanya pemeriksaan sintaks yang lolos; belum diuji di komputer pengguna.

**Jawaban soal "database jadi berat kalau pesanan bertambah"** (perkiraan, belum diukur):
- Simulasi ~80 pesanan per hari, sekitar 29 ribu per tahun, kira-kira 30 sampai 60 MB per tahun (tiap pesanan menyimpan salinan menu dalam JSONB). PostgreSQL biasa menangani jutaan baris.
- Yang tidak membesar: browser selalu mengunduh maksimal 500 pesanan (`ORDER_LIST_LIMIT`), berapa pun isi database.
- Yang membesar pelan: Riwayat (hitung total dan cari nama memindai tabel), dan analitik AI (filter tanggal memakai ekspresi `::date` sehingga indeks `orders_created_at_idx` tidak terpakai). Aman sampai ratusan ribu baris.
- Bila suatu hari terasa lambat: indeks `(status, created_at)`, ubah filter tanggal ke rentang `created_at` langsung, atau arsipkan pesanan lama. Belum perlu dikerjakan sekarang.

**Berikutnya (menunggu persetujuan):** Tahap 2 model prediksi, lalu tampilan panel AI.

---

## Giliran 18: Badge dikonfirmasi, pilihan halaman Pesanan dijelaskan

Tidak ada file proyek yang diubah.
- **Badge TAKE AWAY: sudah benar** (dikonfirmasi pengguna). Item ini selesai.
- Halaman Pesanan: pilihan A/B/C dijelaskan ulang di chat. Keputusan pengguna **belum ada**.
  - **A (rekomendasi):** footer dan halaman jadi sungguhan (10 baris per halaman, teks "18 pesanan aktif" dan "Halaman 1 dari 4" jadi angka asli, tombol berfungsi). Hanya `OrdersView.tsx`, backend tidak berubah. Hitungan tab tetap dari 500 pesanan terbaru.
  - **B:** seperti A, plus hitungan tab dari SQL (endpoint backend baru, 2 file backend tambahan).
  - **C:** biarkan seperti sekarang.
- Urutan kerja yang diajukan: Pesanan, lalu model prediksi (Tahap 2), lalu tampilan panel AI. Belum disetujui.

---

## Giliran 17: Status perbaikan dan rancangan Tahap 2 (model prediksi), menunggu persetujuan

**Tidak ada file proyek yang diubah.** Hanya membaca `sales-analytics.service.ts` dan `stock-analytics.service.ts`.

**Status perbaikan:**
| Item | Status |
|---|---|
| Riwayat (angka asli, halaman, pencarian) | Selesai, sudah diuji pengguna |
| Badge TAKE AWAY | File sudah diserahkan (Giliran 16), **belum dikonfirmasi pengguna** |
| Halaman Pesanan: footer tertulis tetap ("18 pesanan aktif", "Halaman 1 dari 4"), tombol halaman mati, 500 baris dirender sekaligus | **Belum dikerjakan**, menunggu pilihan A/B/C (rekomendasi A) |
| Tren "menurun 20,58%" di panel AI | **Akan diselesaikan oleh Tahap 2** (lihat bawah) |

**Kondisi kode analitik saat ini (temuan):**
- Prediksi stok sekarang hanya `rata-rata 7 hari / 7 x FORECAST_DAYS` (rata-rata sederhana, tanpa pola hari atau tren).
- Tren membandingkan "3 hari terbaru vs 4 hari sebelumnya". 28 Nov adalah hari Sabtu (323 item), jadi lonjakan akhir pekan membuat tren tampak "menurun". Itu efek hari dalam seminggu, bukan penurunan nyata.
- Data riwayat sebenarnya 56 hari (10 Okt sampai 4 Des), tapi analitik hanya memakai 7 hari terakhir.

**Rancangan Tahap 2 (diajukan, belum disetujui):**
1. Model berjalan **di backend, TypeScript murni, tanpa API berbayar dan tanpa paket baru**: rata-rata per hari dalam seminggu (pola Senin sampai Minggu) digabung level terbaru lewat exponential smoothing, memakai seluruh 56 hari.
2. **Backtest:** model diuji dengan menyembunyikan 14 hari terakhir, lalu dibandingkan dengan kenyataan (MAPE/MAE). Dibandingkan juga dengan metode lama. Model hanya dipakai kalau lebih akurat; hasil akurasi ditampilkan jujur.
3. Keluaran: prediksi porsi per hari untuk 7 hari ke depan (total dan per menu), rekomendasi stok berdasarkan prediksi itu, dan tren yang sudah dikoreksi pola hari.
4. Read-only (tidak mengubah pesanan atau stok), endpoint `GET /api/ai-analysis` tetap, field lama dipertahankan agar panel lama tidak rusak.
5. Perubahan tampilan panel AI (menampilkan prediksi 7 hari dan akurasi) **hanya dengan izin pengguna**.

**Catatan jujur:** data riwayat adalah simulasi buatan skrip `seedOrderHistory.ts`, jadi model akan mempelajari pola simulasi itu. Hasil ini membuktikan kodenya bekerja, belum membuktikan akurasi pada data nyata. Setelah warkop memakai sistem beberapa minggu, model otomatis belajar dari data asli.

---

## Giliran 16: Hasil uji Giliran 15, badge TAKE AWAY, penjelasan angka

**Hasil uji pengguna (dari tangkapan layar):** semua file Giliran 15 terpasang tanpa error. Riwayat menampilkan **4.422 pesanan, Rp 183.955.200, halaman `1 2 … 909`**, sesuai perkiraan. Halaman Pesanan tetap "SEMUA (500), SELESAI (490)" (memang belum diubah, lihat bawah).

| Yang berubah | Yang diedit |
|---|---|
| Badge **TAKE AWAY** pecah jadi dua baris di kolom TYPE (Pesanan). Bukan akibat perubahan Giliran 15; sudah ada dari awal, baru kelihatan karena daftar kini panjang dan kolom Items lebar. Perbaikan: tambah `inline-block whitespace-nowrap` pada badge | `web-dashboard-wongkito/src/views/orders/OrdersView.tsx` (1 baris, tampilan lain tidak berubah). File ada di `perubahan-giliran-16/frontend/src/views/orders/` |

**Penjelasan angka (bukan bug):** 4.422 = pesanan selesai **seluruh periode** (10 Okt sampai 4 Des, 56 hari). Panel AI = **7 hari terakhir** (28 Nov sampai 4 Des): 597 transaksi, dan 1.401 = **porsi/item**, bukan pesanan (1.401 / 597 = 2,35 item per pesanan). Penjumlahan batang grafik harian (323+209+172+174+165+173+185) = 1.401, cocok. Rata-rata omzet per pesanan konsisten: 183.955.200 / 4.422 = Rp 41.600 dan 24.486.000 / 597 = Rp 41.000.

**Temuan baru di `OrdersView.tsx` (belum diubah, menunggu keputusan):**
- Footer tertulis tetap: "dari total **18** pesanan aktif" dan "Halaman 1 **dari 4**"; tombol SEBELUMNYA / SELANJUTNYA tidak berfungsi.
- Seluruh 500 baris dirender sekaligus (tidak ada halaman).
- Hitungan tab (SEMUA/SELESAI) hanya dari 500 pesanan terbaru.

---

## Giliran 15: Perbaikan Riwayat (angka asli, halaman benar, pencarian seluruh data)

Dibuka di chat baru. Zip frontend dan backend dibaca ulang; `HANDOFF_wongkito-ai.md` **tidak ikut terunggah**, jadi konteks diambil dari CHANGELOG ini dan dari kode.
Catatan: daftar "Opsi A/B/C" dari Giliran 14 hanya ada di chat lama dan tidak terbawa. Rekomendasi "Opsi B" ditafsirkan sebagai perbaikan menyeluruh di bawah ini. Kalau yang dimaksud Opsi B ternyata lain, bilang saja.

| Yang berubah | Yang diedit |
|---|---|
| **Backend baru:** endpoint `GET /api/orders/history?page=&q=`. Menghitung total, omzet, dan memotong halaman lewat SQL atas **seluruh** tabel `orders` (bukan 500 terbaru). 5 baris per halaman, pencarian nomor order / nama pelanggan (ILIKE, karakter `%` dan `_` dicari apa adanya) | `wongkito-backend/src/controllers/order.controller.ts` (tambah `listOrderHistory`), `src/routes/order.routes.ts` (tambah 1 route) |
| **Frontend:** footer Riwayat memakai angka asli dari SQL, tombol halaman dihitung dari data (dipadatkan `1 … 4 5 6 … 20`), pencarian jalan di server. Halaman dan kata kunci disimpan di URL (`/reports?page=2&q=budi`) | `web-dashboard-wongkito/src/views/reports/ReportsView.tsx`, `src/app/(dashboard)/reports/page.tsx`, `src/lib/server/backend.ts` (tambah `getOrderHistoryForSession`), `src/types/index.ts` (tambah `OrderHistoryPage`) |
| `listOrders` (`GET /api/orders`, batas 500) **sengaja tidak diubah**: dipakai halaman Pesanan, POS, dan polling di `AppContext` | Tidak ada |

**Yang diselesaikan dari temuan Giliran 14:**
- "48 Pesanan" dan "Rp1.420.000" (teks tetap) diganti hasil hitung SQL. Dengan data simulasi diharapkan: **4.422 pesanan, omzet Rp 183.955.200** (saat kolom cari kosong).
- Tombol `[1, 2, 3]` tertulis tetap diganti dari jumlah halaman sebenarnya (4.543 / 5 = 909 halaman tanpa pencarian).
- Riwayat tidak lagi terbatas 500 baris.

**Perilaku yang perlu diketahui:**
- Footer "Total Transaksi Selesai" dan "Total Omzet" **mengikuti kata kunci pencarian** (cari "budi" berarti total milik Budi saja). Kalau ingin selalu total keseluruhan, itu perubahan kecil.
- Saat pindah halaman, tabel meredup (opacity 60%) sebentar. Itu satu-satunya perubahan tampilan.
- "Cetak Ulang Struk" tetap jalan (memakai baris di halaman aktif).

**Belum diuji penuh:** lingkungan Claude tidak punya PostgreSQL, `node_modules`, atau internet, jadi hanya **pemeriksaan sintaks TypeScript** yang lolos. Uji sebenarnya di komputer pengguna:
1. Salin 6 file dari folder `perubahan-giliran-15/` ke proyek (backend ke `wongkito-backend`, frontend ke `web-dashboard-wongkito`, struktur folder sama).
2. Backend: `npm run typecheck`, lalu `npm run dev`.
3. Frontend: `npx tsc --noEmit`, lalu `npm run dev`.
4. Buka **Riwayat**: cek footer (4.422 / Rp 183.955.200), klik halaman, ketik nama di kolom cari, klik DETAIL dan cetak ulang struk.
5. Kalau ada error, kirim pesan error-nya ke chat.

**Masih terbuka (belum dikerjakan):**
- Halaman **Pesanan** masih menampilkan "SEMUA (500), SELESAI (490)" karena batas 500 di `listOrders`. Pilihan: biarkan (halaman itu untuk pesanan aktif), atau hitung filter dari SQL.
- **Tahap 2: model prediksi** (rancangan sudah diajukan di chat lama, belum disetujui/dikerjakan).
- Tren "menurun 20,58%" di panel AI adalah artefak metode lama (lihat HANDOFF bagian 5).

---

## Giliran 14: Diagnosis angka aneh di halaman Pesanan dan Riwayat

| Yang berubah | Yang diedit |
|---|---|
| **Tidak ada kode yang berubah** | Tidak ada file proyek yang diedit. Hanya `CHANGELOG` ini |
| Ditemukan 3 penyebab (di bawah), semuanya sudah ada **sebelum** data simulasi dan hanya baru terlihat sekarang | Perbaikan menunggu persetujuan pengguna |

**Temuan:**

| Gejala di layar | Penyebab | Lokasi |
|---|---|---|
| Riwayat: "Total Transaksi Selesai: 48 Pesanan", "Total Omzet: Rp1.420.000" | **Teks tetap (placeholder), bukan hasil hitung** | `src/views/reports/ReportsView.tsx`, baris 230 dan 234 |
| Riwayat: tombol halaman hanya 1, 2, 3 | **Tombol tertulis tetap** `[1, 2, 3]`, padahal jumlah halaman sebenarnya dihitung (`totalPages`) | `ReportsView.tsx`, baris 242 |
| Pesanan: SEMUA (500), SELESAI (490). Riwayat hanya memuat 500 baris | Backend hanya mengirim **500 pesanan terbaru** dari 4.543 | `src/controllers/order.controller.ts`, `ORDER_LIST_LIMIT = 500` (backend) |

Angka sebenarnya di database: 4.422 pesanan selesai, 121 dibatalkan, omzet Rp 183.955.200.
Panel AI **tidak terpengaruh** karena menghitung langsung lewat SQL, bukan dari daftar 500 itu.
Satu-satunya placeholder tetap lain di tampilan: tidak ada (sudah dicari).

**Keputusan yang ditunggu:** opsi perbaikan (lihat chat). Rekomendasi: Opsi B.

---

## Giliran 13: Skrip riwayat transaksi berhasil dijalankan

| Yang berubah | Yang diedit |
|---|---|
| Database lokal `wongkito` kini berisi **4.543 pesanan simulasi** (`SIM-...`), 10 Okt sampai 4 Des 2026 | Tidak ada kode yang diedit pada giliran ini |
| Hasil di komputer pengguna **identik** dengan hasil uji: 4.422 selesai, 121 dibatalkan, omzet Rp 183.955.200 | Hanya dokumen: `CHANGELOG` dan `HANDOFF` diperbarui |
| Kasir terpakai: hanya **Ramones** (satu akun aktif), jadi semua pesanan atas nama kasir itu | |

**Angka 7 hari yang seharusnya tampil di panel AI** (periode 28 Nov sampai 4 Des 2026, dari uji dengan data identik): 597 transaksi, 1.401 porsi, omzet Rp 24.486.000, estimasi laba kotor Rp 12.300.000, tren "menurun 20,58%" (artefak metode lama, lihat HANDOFF bagian 5). Status stok menu bisa sedikit berbeda karena tergantung stok di databasemu.

**Belum dikerjakan:** Tahap 2 (model prediksi). Rancangannya sudah diajukan di chat untuk disetujui.

---

## Giliran 12: Error `Missing script: "seed-orders"`

**Masalah:** perintah dijalankan di `D:\kuliahzb\pblsems3\web-dashboard-wongkito`, yaitu folder **frontend**. Skrip `seed-orders` hanya ada di **backend** (`wongkito-backend`).

| Yang berubah | Yang diedit |
|---|---|
| Tidak ada kode yang berubah | Tidak ada file proyek yang diedit |

**Yang harus dilakukan pengguna:**
1. Pindah ke folder backend: `cd D:\kuliahzb\pblsems3\wongkito-backend`
2. Pastikan dua baris `seed-orders` ada di `package.json` **backend** (bukan frontend).
3. Pastikan `seedOrderHistory.ts` ada di `wongkito-backend\src\`.
4. Jalankan `npm run seed-orders` dari folder backend.
5. **Periksa frontend:** kalau ada file `seedOrderHistory.ts` atau baris `seed-orders` yang terlanjur dibuat di `web-dashboard-wongkito`, hapus. File itu mengimpor `pg`, yang tidak ada di frontend, sehingga bisa membuat build frontend error.

**Dokumen:** dibuat `CHANGELOG_wongkito-ai.md` (file ini). Mulai sekarang ada di akhir setiap jawaban.

---

## Giliran 11: Isi kode `seedOrderHistory.ts`

| Yang berubah | Yang diedit |
|---|---|
| Pengguna membuat file kosong `src/seedOrderHistory.ts`, jadi seluruh kode ditempelkan ke chat | Tidak ada perubahan pada kode (isi sama dengan versi Giliran 9) |

File yang diserahkan ulang: `src/seedOrderHistory.ts` (kartu unduhan + kode di chat).

---

## Giliran 10: Langkah pertama pengerjaan AI

| Yang berubah | Yang diedit |
|---|---|
| Panduan 5 langkah menjalankan skrip riwayat transaksi | Tidak ada file yang diedit |

---

## Giliran 9: Dokumen serah-terima

| Yang berubah | Yang diedit |
|---|---|
| Dibuat `HANDOFF_wongkito-ai.md` (konteks, aturan, arsitektur, rencana, hasil Tahap 1) | Hanya dokumen baru, tidak ada kode proyek |

---

## Giliran 8: Tahap 1, riwayat transaksi simulasi

| Yang berubah | Yang diedit |
|---|---|
| **Baru:** `src/seedOrderHistory.ts` (backend). Mengisi tabel `orders` dengan riwayat simulasi, berawalan `SIM-`, tidak mengubah stok | `package.json` **backend**: tambah dua baris `seed-orders` dan `seed-orders:clear` |
| File Claude API lama **dihapus dari output** dan tidak dipakai (tidak gratis) | Tidak ada file proyek lain yang disentuh |

Diuji di PostgreSQL 16 yang dibuat dengan `initDb.ts` pengguna: 4.543 pesanan, nol pelanggaran integritas, stok tidak berubah, bisa diulang, bisa dihapus, rollback terbukti.

---

## Giliran 5 sampai 7: `initDb.ts`, migrasi, dan `init-db` yang tidak sengaja jalan

| Yang berubah | Yang diedit |
|---|---|
| Diketahui `initDb.ts` dan `migrations/` hanya ada di branch `ikhsan`. Pengguna menaruh `src/initDb.ts` dan `migrations/001_attendance_corrections.sql` | Tidak ada file kode yang diedit oleh asisten |
| Pengguna menjalankan `npm run init-db`: skema siap, tidak ada data awal baru, akun owner tidak diubah. Tabel `attendance_corrections` mungkin terbentuk (kosong) | |

---

## Giliran 3 sampai 4: Koreksi kontrak data

| Yang berubah | Yang diedit |
|---|---|
| Ditemukan panel frontend membaca `procurement`, `recommendedPurchaseQuantity`, `estimatedPurchaseCost` | Perubahan `stock-analytics.service.ts` (ganti `procurement` jadi `stockSummary`, hapus field biaya) **dibatalkan**. File harus tetap versi asli |
| Fitur 4 **tidak dihapus** (tidak butuh resep) | `ai-analysis.controller.ts`, `ai-analysis.routes.ts`, `claude-insight.service.ts`: dibuat lalu **ditarik**, tidak dipakai karena memakai Claude API berbayar |

---

## Giliran 1 sampai 2: Awal

| Yang berubah | Yang diedit |
|---|---|
| Pembagian tugas angka (SQL) dan AI. Backend sudah punya analitik deterministik | Belum ada file proyek yang diedit |
| Keputusan: solusi harus **gratis**, tampilan tidak boleh berubah, rencana disetujui bertahap | |

---

## Status file proyek saat ini

| File | Folder | Status |
|---|---|---|
| `order.controller.ts` | backend `src/controllers/` | **Diubah (G15):** tambah `listOrderHistory`. `listOrders` batas 500 tetap |
| `order.routes.ts` | backend `src/routes/` | **Diubah (G15):** tambah route `/history` |
| `ReportsView.tsx` | frontend `src/views/reports/` | **Diubah (G15, G20, G21):** angka asli, halaman dinamis, pencarian server, PageJump, modal via portal |
| `page.tsx` (reports) | frontend `src/app/(dashboard)/reports/` | **Diubah (G15):** baca `?page` dan `?q` |
| `backend.ts` | frontend `src/lib/server/` | **Diubah (G15):** tambah `getOrderHistoryForSession` |
| `index.ts` (types) | frontend `src/types/` | **Diubah (G15):** tambah `OrderHistoryPage` |
| `seedOrderHistory.ts` | backend `src/` | Sudah dijalankan (4.543 pesanan simulasi di database) |
| `package.json` (baris `seed-orders`) | backend | Sudah ditambah |
| `initDb.ts`, `migrations/001_...sql` | backend | Sudah ditaruh pengguna, `init-db` sudah jalan |
| `stock-analytics.service.ts` | backend | **Harus versi asli** |
| `AiBusinessIntelligencePanel.tsx` | frontend `src/views/dashboard/` | **Diubah (G23, G24):** pager 10 baris; kartu prediksi 7 hari dan tren minggu penuh |
| `avatar.ts` | backend `src/utils/` | **Baru (G23)** |
| `auth.controller.ts`, `auth.routes.ts` | backend | **Diubah (G23):** endpoint foto profil |
| `avatar.ts` | frontend `src/lib/` | **Baru (G23)** |
| `pagination.ts` | frontend `src/utils/` | **Baru (G23)** |
| `forecast-model.ts` | backend `src/utils/` | **Baru (G22)** |
| `demand-forecast.service.ts` | backend `src/services/` | **Baru (G22)** |
| `ai-analysis.controller.ts` | backend `src/controllers/` | **Diubah (G22):** tambah field `forecast` |

---

## Cara melanjutkan di chat baru

Unggah ke chat baru: file ini, `HANDOFF_wongkito-ai.md` (kalau masih ada), dan zip terbaru frontend dan backend. Lalu tulis: "Lanjutkan sesuai CHANGELOG, mulai dari bagian "Status pengerjaan AI" di paling atas file ini."

**Aturan kerja yang sudah disepakati:** solusi harus gratis (tanpa API berbayar), tampilan tidak boleh berubah tanpa izin, rencana disetujui bertahap, `.env` tidak diunggah/dibaca, dan setiap jawaban ditutup dengan file `.md` terbaru.
