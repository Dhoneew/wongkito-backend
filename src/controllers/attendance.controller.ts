import type { Request, Response } from 'express';
import { isUniqueViolation, withTransaction } from '../db.js';
import { isOwner, sessionOf } from '../middleware/auth.middleware.js';
import { validated } from '../middleware/validate.middleware.js';
import {
  type AttendanceFilters,
  type AttendanceScope,
  closeTodayAttendance,
  countAttendance,
  findAttendanceById,
  findAttendancePage,
  findCorrections,
  findTodayAttendance,
  hasAttendanceToday,
  insertCheckIn,
  insertCorrection,
  lockAttendance,
  snapshotOf,
  summarizeAttendance,
  updateAttendanceTimes,
} from '../models/attendance.model.js';
import { roleFromLoginId } from '../utils/access.js';
import { HttpError, param } from '../utils/http.js';
import type { CurrentSession } from '../utils/session.js';
import type { AttendanceListResponse, AttendancePagination, AttendanceSummaryResponse } from '../utils/types.js';
import type { AttendanceListQuery, CorrectionInput } from '../validators/attendance.validator.js';

// Staff attendance: one row per person per day (Asia/Jakarta), with check-in and check-out time.
// Kasir see and record their own attendance; the Owner sees everyone's and may correct with an audit trail.

// Minutes after the shift start before a check-in counts as "Terlambat".
const LATE_GRACE_MINUTES = 15;

// "Pagi (07.00–15.00)" → 420 (minutes after midnight); null when the shift has no time in it.
const shiftStartMinutes = (shift: string): number | null => {
  const match = /(\d{1,2})[.:](\d{2})/.exec(shift);
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
};

const jakartaMinutesNow = (): number => {
  const [h, m] = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  })
    .format(new Date())
    .split(':')
    .map(Number);
  return h * 60 + m;
};

// Asia/Jakarta is fixed UTC+7, so an explicit offset keeps this independent of the server's time zone.
const toJakartaInstant = (workDate: string, time: string): Date => {
  const instant = new Date(`${workDate}T${time}:00+07:00`);
  if (Number.isNaN(instant.getTime())) throw new HttpError(400, 'Tanggal atau waktu koreksi tidak valid.');
  return instant;
};

const requireKasir = (session: CurrentSession): void => {
  if (roleFromLoginId(session.account.login_id) !== 'kasir') {
    throw new HttpError(403, 'Hanya kasir yang boleh melakukan absensi.');
  }
};

// The rows a list may show. Kasir are always restricted to their own rows (query params cannot widen this),
// and the employee and status filters are Owner-only.
const scopeFor = (session: CurrentSession, filters: AttendanceFilters): AttendanceScope => {
  const owner = isOwner(session);
  if (!owner && (filters.employee !== null || filters.status !== null)) {
    throw new HttpError(403, 'Filter karyawan dan status hanya tersedia untuk Owner.');
  }
  return {
    from: filters.from,
    to: filters.to,
    employee: filters.employee,
    status: filters.status,
    onlyLoginId: owner ? null : session.account.login_id,
  };
};

// GET /api/attendance?from=&to=&page=1&limit=10&employee=&status= — default: last 30 days, 10 rows.
// Query checked by attendanceListQuery.
export const listAttendance = async (_req: Request, res: Response) => {
  const { page, limit, ...filters } = validated<AttendanceListQuery>(res);
  const scope = scopeFor(sessionOf(res), filters);

  const total = await countAttendance(scope);
  const attendance = await findAttendancePage(scope, limit, (page - 1) * limit);

  const pagination: AttendancePagination = { page, limit, total, totalPages: Math.ceil(total / limit) };
  const response: AttendanceListResponse = { attendance, pagination };
  res.json(response);
};

// GET /api/attendance/summary — full filtered counts, never derived from a page slice.
// Query checked by attendanceFilterQuery.
export const attendanceSummary = async (_req: Request, res: Response) => {
  const scope = scopeFor(sessionOf(res), validated<AttendanceFilters>(res));
  const response: AttendanceSummaryResponse = { summary: await summarizeAttendance(scope) };
  res.json(response);
};

// GET /api/attendance/today — own record for today, or null.
export const todayAttendance = async (_req: Request, res: Response) => {
  const { account } = sessionOf(res);
  res.json({ attendance: await findTodayAttendance(account.login_id) });
};

// POST /api/attendance/check-in — kasir only, once per day. Server sets the time and date.
export const checkIn = async (_req: Request, res: Response) => {
  const session = sessionOf(res);
  requireKasir(session);
  const { account } = session;
  const start = shiftStartMinutes(account.shift);
  const status = start !== null && jakartaMinutesNow() > start + LATE_GRACE_MINUTES ? 'Terlambat' : 'Hadir';

  try {
    const attendance = await insertCheckIn(account.login_id, status);
    res.status(201).json({ attendance });
  } catch (err) {
    if (isUniqueViolation(err)) throw new HttpError(409, 'Kamu sudah absen masuk hari ini.');
    throw err;
  }
};

// POST /api/attendance/check-out — kasir only, closes today's record. Server sets the time.
export const checkOut = async (_req: Request, res: Response) => {
  const session = sessionOf(res);
  requireKasir(session);
  const { account } = session;

  const attendance = await closeTodayAttendance(account.login_id);
  if (!attendance) {
    // Nothing was closed: say whether there was no check-in or the check-out already happened.
    if (!(await hasAttendanceToday(account.login_id))) throw new HttpError(409, 'Kamu belum absen masuk hari ini.');
    throw new HttpError(409, 'Kamu sudah absen pulang hari ini.');
  }
  res.json({ attendance });
};

// PATCH /api/attendance/:id/correct — Owner only. Body checked by correctionBody.
// Writes an immutable audit row in the same transaction.
export const correctAttendance = async (req: Request, res: Response) => {
  const session = sessionOf(res);
  if (!isOwner(session)) throw new HttpError(403, 'Hanya Owner yang boleh mengoreksi absensi.');

  const id = param(req, 'id');
  const input = validated<CorrectionInput>(res);

  const result = await withTransaction(async (client) => {
    // Lock the attendance row before reading the snapshot so concurrent corrections form one chain.
    const before = await lockAttendance(client, id);
    if (!before) throw new HttpError(404, 'Data absensi tidak ditemukan.');

    const checkInTime = input.checkInTime ?? before.checkInTime;
    const checkOutTime = input.checkOutTime ?? before.checkOutTime ?? null;
    const status = input.status ?? before.status;

    if (checkOutTime && checkOutTime < checkInTime) {
      throw new HttpError(400, 'Waktu check-out tidak boleh lebih awal dari check-in.');
    }
    const checkInAt = toJakartaInstant(before.date, checkInTime);
    const checkOutAt = checkOutTime ? toJakartaInstant(before.date, checkOutTime) : null;
    if (checkOutAt && checkOutAt < checkInAt) {
      throw new HttpError(400, 'Waktu check-out tidak boleh lebih awal dari check-in.');
    }

    await updateAttendanceTimes(client, id, checkInAt, checkOutAt, status);
    const after = (await findAttendanceById(id, client))!;

    await insertCorrection(client, {
      attendanceId: id,
      correctedBy: session.account.login_id,
      before: snapshotOf(before),
      after: snapshotOf(after),
      reason: input.reason,
    });

    return { attendance: after };
  });

  res.json(result);
};

// GET /api/attendance/:id/corrections — Owner only, read-only audit trail.
export const listCorrections = async (req: Request, res: Response) => {
  const session = sessionOf(res);
  if (!isOwner(session)) throw new HttpError(403, 'Hanya Owner yang boleh melihat riwayat koreksi.');

  res.json({ corrections: await findCorrections(param(req, 'id')) });
};
