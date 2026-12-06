import type { Request } from 'express';
import type { AttendanceFilters } from '../models/attendance.model.js';
import { HttpError, optionalDate, requireNumber, requireOneOf, requireString } from '../utils/http.js';
import type { AttendanceStatus } from '../utils/types.js';

const ATTENDANCE_STATUSES = ['Hadir', 'Terlambat'] as const;
const DEFAULT_PAGE = 1;
const DEFAULT_PAGE_SIZE = 10;
const MAX_PAGE_SIZE = 100;
const TIME_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)$/;

type Query = Request['query'];

const isSet = (value: unknown): boolean => value !== undefined && value !== '';

// GET /api/attendance/summary?from=&to=&employee=&status=
// Only the format is checked here; the controller refuses employee and status for a kasir.
export const attendanceFilterQuery = (query: Query): AttendanceFilters => {
  const from = optionalDate(query.from, 'Tanggal awal');
  const to = optionalDate(query.to, 'Tanggal akhir');
  if (from && to && from > to) {
    throw new HttpError(400, 'Tanggal awal tidak boleh setelah tanggal akhir.');
  }

  return {
    from,
    to,
    employee: isSet(query.employee) ? requireString(query.employee, 'Karyawan', { min: 1, max: 100 }) : null,
    status: isSet(query.status) ? requireOneOf(query.status, ATTENDANCE_STATUSES, 'Status') : null,
  };
};

const pageValue = (value: unknown, label: string, fallback: number, max: number): number =>
  isSet(value) ? requireNumber(value, label, { min: 1, max }) : fallback;

export interface AttendanceListQuery extends AttendanceFilters {
  page: number;
  limit: number;
}

// GET /api/attendance?from=&to=&employee=&status=&page=1&limit=10
export const attendanceListQuery = (query: Query): AttendanceListQuery => ({
  ...attendanceFilterQuery(query),
  page: pageValue(query.page, 'Halaman', DEFAULT_PAGE, 1_000_000_000),
  limit: pageValue(query.limit, 'Limit per halaman', DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE),
});

// Correction times are Jakarta wall-clock values (HH:mm) on the record's own date.
const correctionTime = (value: unknown, label: string): string => {
  if (typeof value !== 'string' || !TIME_PATTERN.test(value)) {
    throw new HttpError(400, `${label} harus berformat HH:mm (24 jam).`);
  }
  return value;
};

// null = keep the current value.
export interface CorrectionInput {
  reason: string;
  checkInTime: string | null;
  checkOutTime: string | null;
  status: AttendanceStatus | null;
}

// PATCH /api/attendance/:id/correct  { reason, checkInTime?, checkOutTime?, status? }: at least one of the last three.
export const correctionBody = (body: Record<string, unknown>): CorrectionInput => {
  const reason = requireString(body.reason, 'Alasan koreksi', { min: 1, max: 500 });

  const hasCheckIn = body.checkInTime !== undefined;
  const hasCheckOut = body.checkOutTime !== undefined;
  const hasStatus = body.status !== undefined;
  if (!hasCheckIn && !hasCheckOut && !hasStatus) {
    throw new HttpError(400, 'Minimal satu data harus dikoreksi.');
  }

  return {
    reason,
    checkInTime: hasCheckIn ? correctionTime(body.checkInTime, 'Waktu check-in') : null,
    checkOutTime: hasCheckOut ? correctionTime(body.checkOutTime, 'Waktu check-out') : null,
    status: hasStatus ? requireOneOf(body.status, ATTENDANCE_STATUSES, 'Status') : null,
  };
};
