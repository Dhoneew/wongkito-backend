import type pg from 'pg';
import { query, queryOn } from '../db.js';
import { ROLE_LABEL, roleFromLoginId } from '../utils/access.js';
import type {
  AttendanceCorrection,
  AttendanceRecord,
  AttendanceSnapshot,
  AttendanceStatus,
  AttendanceSummary,
} from '../utils/types.js';

// attendance and attendance_corrections tables: one row per person per day (Asia/Jakarta).

// Without from/to, lists cover the last 30 days.
const DEFAULT_RANGE_DAYS = 30;

interface AttendanceRow {
  id: string;
  login_id: string;
  staff_name: string;
  avatar_url: string | null;
  work_date: string;
  check_in: string;
  check_out: string | null;
  duration_minutes: number | null;
  status: AttendanceStatus;
}

interface CorrectionRow {
  id: string;
  attendance_id: string;
  corrected_by: string;
  before_data: AttendanceSnapshot;
  after_data: AttendanceSnapshot;
  reason: string;
  corrected_at: string;
}

const ATTENDANCE_FROM = `
    FROM attendance t
    JOIN staff_accounts a ON a.login_id = t.login_id`;

const SELECT_ATTENDANCE = `
  SELECT t.id, t.login_id, a.name AS staff_name, a.avatar_url,
         to_char(t.work_date, 'YYYY-MM-DD') AS work_date,
         to_char(t.check_in AT TIME ZONE 'Asia/Jakarta', 'HH24:MI') AS check_in,
         to_char(t.check_out AT TIME ZONE 'Asia/Jakarta', 'HH24:MI') AS check_out,
         round(extract(epoch FROM (t.check_out - t.check_in)) / 60)::int AS duration_minutes,
         t.status
  ${ATTENDANCE_FROM}`;

const toRecord = (row: AttendanceRow): AttendanceRecord => {
  const role = roleFromLoginId(row.login_id);
  return {
    id: row.id,
    loginId: row.login_id,
    staffName: row.staff_name,
    role: role ? ROLE_LABEL[role] : '',
    date: row.work_date,
    checkInTime: row.check_in,
    ...(row.check_out ? { checkOutTime: row.check_out } : {}),
    durationMinutes: row.duration_minutes,
    status: row.status,
    ...(row.avatar_url ? { avatar: row.avatar_url } : {}),
  };
};

// The part of a record kept in the correction audit trail.
export const snapshotOf = (record: AttendanceRecord): AttendanceSnapshot => ({
  date: record.date,
  checkInTime: record.checkInTime,
  ...(record.checkOutTime ? { checkOutTime: record.checkOutTime } : {}),
  status: record.status,
});

// --- Lists (paginated list and summary) ---

export interface AttendanceFilters {
  from: string | null;
  to: string | null;
  employee: string | null;
  status: AttendanceStatus | null;
}

// The rows a list may show: the filters, and onlyLoginId for a kasir (always restricted to their own rows).
export interface AttendanceScope extends AttendanceFilters {
  onlyLoginId: string | null;
}

// Escape LIKE wildcards so a typed % or _ is treated as part of the keyword.
const likePattern = (value: string): string => `%${value.replace(/[\\%_]/g, '\\$&')}%`;

// Shared by the paginated list and the summary count so both use identical filters.
const whereFor = (scope: AttendanceScope): { where: string; params: unknown[] } => {
  const params: unknown[] = [scope.from, scope.to, DEFAULT_RANGE_DAYS];
  let where = `WHERE t.work_date >= COALESCE($1::date, (now() AT TIME ZONE 'Asia/Jakarta')::date - $3::int)
                 AND t.work_date <= COALESCE($2::date, (now() AT TIME ZONE 'Asia/Jakarta')::date)`;

  if (scope.onlyLoginId) {
    params.push(scope.onlyLoginId);
    where += ` AND t.login_id = $${params.length}`;
  }
  if (scope.employee) {
    params.push(likePattern(scope.employee));
    where += ` AND (a.name ILIKE $${params.length} ESCAPE E'\\\\' OR t.login_id ILIKE $${params.length} ESCAPE E'\\\\')`;
  }
  if (scope.status) {
    params.push(scope.status);
    where += ` AND t.status = $${params.length}`;
  }

  return { where, params };
};

export const countAttendance = async (scope: AttendanceScope): Promise<number> => {
  const { where, params } = whereFor(scope);
  const { rows } = await query<{ total: number }>(`SELECT COUNT(*)::int AS total ${ATTENDANCE_FROM} ${where}`, params);
  return rows[0]?.total ?? 0;
};

// Newest first.
export const findAttendancePage = async (scope: AttendanceScope, limit: number, offset: number): Promise<AttendanceRecord[]> => {
  const { where, params } = whereFor(scope);
  const dataParams = [...params, limit, offset];
  const { rows } = await query<AttendanceRow>(
    `${SELECT_ATTENDANCE} ${where}
      ORDER BY t.work_date DESC, t.check_in DESC, t.id DESC
      LIMIT $${dataParams.length - 1} OFFSET $${dataParams.length}`,
    dataParams
  );
  return rows.map(toRecord);
};

// Counts over the full filtered data, never derived from a page slice.
export const summarizeAttendance = async (scope: AttendanceScope): Promise<AttendanceSummary> => {
  const { where, params } = whereFor(scope);
  const { rows } = await query<AttendanceSummary>(
    `SELECT COUNT(*) FILTER (WHERE t.status = 'Hadir')::int AS hadir,
            COUNT(*) FILTER (WHERE t.status = 'Terlambat')::int AS terlambat,
            COUNT(*)::int AS total
       ${ATTENDANCE_FROM} ${where}`,
    params
  );
  return { hadir: rows[0]?.hadir ?? 0, terlambat: rows[0]?.terlambat ?? 0, total: rows[0]?.total ?? 0 };
};

// --- Own attendance (check-in / check-out) ---

export const findTodayAttendance = async (loginId: string): Promise<AttendanceRecord | null> => {
  const { rows } = await query<AttendanceRow>(
    `${SELECT_ATTENDANCE} WHERE t.login_id = $1 AND t.work_date = (now() AT TIME ZONE 'Asia/Jakarta')::date`,
    [loginId]
  );
  return rows[0] ? toRecord(rows[0]) : null;
};

// Pass the client to read inside a transaction. null when the id doesn't exist.
export const findAttendanceById = async (id: string, client?: pg.PoolClient): Promise<AttendanceRecord | null> => {
  const { rows } = await queryOn<AttendanceRow>(client, `${SELECT_ATTENDANCE} WHERE t.id = $1`, [id]);
  return rows[0] ? toRecord(rows[0]) : null;
};

// Today's row, with the date and time taken from the server. A second check-in the same day fails
// with unique_violation.
export const insertCheckIn = async (loginId: string, status: AttendanceStatus): Promise<AttendanceRecord> => {
  const { rows: inserted } = await query<{ id: string }>(
    `INSERT INTO attendance (login_id, work_date, status)
     VALUES ($1, (now() AT TIME ZONE 'Asia/Jakarta')::date, $2)
     RETURNING id`,
    [loginId, status]
  );
  const { rows } = await query<AttendanceRow>(`${SELECT_ATTENDANCE} WHERE t.id = $1`, [inserted[0].id]);
  return toRecord(rows[0]);
};

// Closes today's open record. Atomic guard: only the first request that still has check_out = NULL wins.
// null when nothing was closed (no check-in today, or already checked out).
export const closeTodayAttendance = async (loginId: string): Promise<AttendanceRecord | null> => {
  const { rows: closed } = await query<{ id: string }>(
    `UPDATE attendance
        SET check_out = now(), updated_at = now()
      WHERE login_id = $1
        AND work_date = (now() AT TIME ZONE 'Asia/Jakarta')::date
        AND check_out IS NULL
      RETURNING id`,
    [loginId]
  );
  if (!closed[0]) return null;

  const { rows } = await query<AttendanceRow>(`${SELECT_ATTENDANCE} WHERE t.id = $1`, [closed[0].id]);
  return toRecord(rows[0]);
};

// Whether the account has a record today (picks the right message after a refused check-out).
export const hasAttendanceToday = async (loginId: string): Promise<boolean> => {
  const { rows } = await query<{ id: string; check_out: Date | null }>(
    `SELECT id, check_out FROM attendance
      WHERE login_id = $1 AND work_date = (now() AT TIME ZONE 'Asia/Jakarta')::date`,
    [loginId]
  );
  return Boolean(rows[0]);
};

// --- Owner correction (one transaction) ---

// Locks the row until COMMIT so concurrent corrections form one chain. null when the id doesn't exist.
export const lockAttendance = async (client: pg.PoolClient, id: string): Promise<AttendanceRecord | null> => {
  const { rows } = await client.query<AttendanceRow>(`${SELECT_ATTENDANCE} WHERE t.id = $1 FOR UPDATE OF t`, [id]);
  return rows[0] ? toRecord(rows[0]) : null;
};

export const updateAttendanceTimes = async (
  client: pg.PoolClient,
  id: string,
  checkIn: Date,
  checkOut: Date | null,
  status: AttendanceStatus
): Promise<void> => {
  await client.query(
    `UPDATE attendance SET check_in = $2, check_out = $3, status = $4, updated_at = now() WHERE id = $1`,
    [id, checkIn, checkOut, status]
  );
};

export interface CorrectionEntry {
  attendanceId: string;
  correctedBy: string;
  before: AttendanceSnapshot;
  after: AttendanceSnapshot;
  reason: string;
}

// Immutable audit row, written in the same transaction as the correction.
export const insertCorrection = async (client: pg.PoolClient, entry: CorrectionEntry): Promise<void> => {
  await client.query(
    `INSERT INTO attendance_corrections (attendance_id, corrected_by, before_data, after_data, reason)
     VALUES ($1, $2, $3, $4, $5)`,
    [entry.attendanceId, entry.correctedBy, JSON.stringify(entry.before), JSON.stringify(entry.after), entry.reason]
  );
};

// Audit trail of one record, newest first.
export const findCorrections = async (attendanceId: string): Promise<AttendanceCorrection[]> => {
  const { rows } = await query<CorrectionRow>(
    `SELECT c.id, c.attendance_id, c.corrected_by, c.before_data, c.after_data, c.reason,
            to_char(c.corrected_at AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD HH24:MI') AS corrected_at
       FROM attendance_corrections c
      WHERE c.attendance_id = $1
      ORDER BY c.corrected_at DESC`,
    [attendanceId]
  );
  return rows.map((row) => ({
    id: row.id,
    attendanceId: row.attendance_id,
    correctedBy: row.corrected_by,
    before: row.before_data,
    after: row.after_data,
    reason: row.reason,
    correctedAt: row.corrected_at,
  }));
};
