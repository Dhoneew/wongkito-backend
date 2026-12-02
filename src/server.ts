<<<<<<< Updated upstream
=======
import { randomUUID } from 'node:crypto';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { type NextFunction, type Request, type Response } from 'express';
import { testConnection } from './db.js';
import attendanceRoutes from './routes/attendance.routes.js';
import authRoutes from './routes/auth.routes.js';
import dashboardRoutes from './routes/dashboard.routes.js';
import aiAnalysisRoutes from './routes/ai-analysis.routes.js';
import inventoryRoutes from './routes/inventory.routes.js';
import menuRoutes from './routes/menu.routes.js';
import notificationRoutes from './routes/notification.routes.js';
import orderRoutes from './routes/order.routes.js';
import settingsRoutes from './routes/settings.routes.js';
import teamRoutes from './routes/team.routes.js';
import { HttpError } from './utils/http.js';
import { logError, logInfo, logWarn } from './utils/logger.js';
>>>>>>> Stashed changes

import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import { testConnection } from "./db.js";
import authRoutes from "./routes/auth.routes.js";
import {
  authenticateToken,
  authorizeRoles,
  type AuthRequest,
} from "./middleware/auth.middleware.js";

dotenv.config();

const app = express();
const PORT = Number(process.env.PORT || 5000);

app.use(cors());
app.use(express.json());

// Memeriksa identitas pengguna dari token
app.get(
  "/api/auth/me",
  authenticateToken,
  (req: AuthRequest, res) => {
    res.json({
      success: true,
      message: "Token valid.",
      user: req.user,
    });
  }
);

// Endpoint pengujian khusus superadmin (owner)
app.get(
  "/api/owner/test",
  authenticateToken,
  authorizeRoles("superadmin"),
  (_req, res) => {
    res.json({
      success: true,
      message: "Akses owner berhasil.",
    });
  }
);

// Route autentikasi
app.use("/api/auth", authRoutes);

// Memeriksa backend
app.get("/", (_req, res) => {
  res.json({
    success: true,
    message: "Backend WKM berhasil berjalan!",
  });
});

// Memeriksa koneksi database
app.get("/api/health/db", async (_req, res) => {
  try {
    await testConnection();

    res.json({
      success: true,
      message: "Koneksi database WKM berhasil!",
    });
  } catch (error) {
    console.error("Koneksi database gagal:", error);

    res.status(500).json({
      success: false,
      message: "Koneksi database gagal. Periksa konfigurasi .env.",
    });
  }
<<<<<<< Updated upstream
=======
  next(new HttpError(403, 'Permintaan ditolak.'));
});

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/accounts', teamRoutes);
app.use('/api/menu', menuRoutes);
app.use('/api/stock', inventoryRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/settings', settingsRoutes);
app.use('/api/attendance', attendanceRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/dashboard/ai-analysis', aiAnalysisRoutes);

// Backend check
app.get('/', (_req, res) => {
  res.json({ message: 'Backend Warkop Wong Kito berjalan.' });
});

// Database check
app.get('/api/health/db', async (_req, res) => {
  await testConnection();
  res.json({ message: 'Koneksi database berhasil.' });
});

app.use('/api', (_req, _res, next) => next(new HttpError(404, 'Endpoint tidak ditemukan.')));

// Every error ends here and goes out as { error: '<pesan>' }.
// eslint-disable-next-line @typescript-eslint/no-unused-vars
app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof HttpError) {
    res.set(err.headers).status(err.status).json({ error: err.message });
    return;
  }
  // Malformed JSON body from express.json().
  if (typeof err === 'object' && err !== null && (err as { type?: string }).type === 'entity.parse.failed') {
    res.status(400).json({ error: 'Format data tidak valid.' });
    return;
  }
  if (typeof err === 'object' && err !== null && (err as { type?: string }).type === 'entity.too.large') {
    res.status(413).json({ error: 'Data yang dikirim terlalu besar.' });
    return;
  }

  res.locals.errorName = err instanceof Error ? err.name : 'Unknown';
  if (err instanceof Error && err.message.startsWith('DATABASE_URL')) {
    res.locals.errorCode = 'DB_CONFIG';
    res.status(503).json({ error: 'Server belum terhubung ke database.' });
    return;
  }
  const code = typeof err === 'object' && err !== null ? (err as { code?: string }).code : undefined;
  if (code === 'ECONNREFUSED' || code === '28P01' || code === '3D000') {
    res.locals.errorCode = 'DB_CONNECTION';
    res.status(503).json({ error: 'Server tidak bisa terhubung ke database.' });
    return;
  }

  res.locals.errorCode = 'INTERNAL_ERROR';
  console.error(err);
  res.status(500).json({ error: 'Terjadi kesalahan di server. Coba lagi.' });
>>>>>>> Stashed changes
});

app.listen(PORT, () => {
  console.log(`Backend berjalan di http://localhost:${PORT}`);
});
