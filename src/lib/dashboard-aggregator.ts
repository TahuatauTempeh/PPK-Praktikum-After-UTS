/**
 * dashboard-aggregator.ts: fungsi murni Dashboard Aslab (Sprint 4, Dev 3).
 * Menghitung KPI, status lab, jadwal, riwayat kegiatan, dan keuangan denda
 * untuk filter Hari/Minggu/Bulan dalam zona WIB. Data mentah datang dari
 * listener Firestore; fungsi ini tidak membaca Firestore sendiri.
 */

import {
  getWibDateAndTime,
  normalizeSessionDate,
  selectLaboratoryActivity,
  type ActivitySession,
} from '@/lib/laboratory-activity';
import type {
  AttendanceStatus,
  Course,
  DashboardPeriodFilter,
  Fine,
  LabMembership,
  Laboratory,
  UserProfile,
} from '@/types';

export type DashboardLab = Pick<Laboratory, 'id' | 'name' | 'building' | 'floor' | 'room' | 'isActive'>;
export type DashboardMembership = Pick<LabMembership, 'laboratoryId' | 'userId' | 'memberRole' | 'isActive'>;
export type DashboardFine = Pick<
  Fine,
  | 'id'
  | 'userId'
  | 'userName'
  | 'userNim'
  | 'sessionId'
  | 'sessionTitle'
  | 'sessionDate'
  | 'laboratoryId'
  | 'amount'
  | 'status'
  | 'paidAt'
>;
/** Catatan presensi Sprint 2/3 belum punya `attendanceStatus`; dihitung tepat waktu. */
export interface DashboardAttendance {
  sessionId: string;
  attendanceStatus?: AttendanceStatus;
}

export interface DashboardInput<S extends ActivitySession = ActivitySession> {
  /** Lab kelolaan Aslab; data di luar lab aktif ini diabaikan. */
  labs: readonly DashboardLab[];
  memberships: readonly DashboardMembership[];
  sessions: readonly S[];
  attendance: readonly DashboardAttendance[];
  fines: readonly DashboardFine[];
}

/** Rentang tanggal WIB inklusif, format YYYY-MM-DD. */
export interface PeriodRange {
  start: string;
  end: string;
}

export type LabActivityStatus = 'ongoing' | 'upcoming' | 'none';

export interface DashboardSummary<S extends ActivitySession = ActivitySession> {
  range: PeriodRange;
  kpi: {
    labCount: number;
    praktikanCount: number;
    sessions: { ongoing: number; scheduled: number; closed: number };
    fines: { paidAmount: number; unpaidAmount: number };
  };
  labStatuses: { lab: DashboardLab; status: LabActivityStatus; session: S | null }[];
  schedule: { ongoing: S[]; upcoming: S[] };
  activityHistory: { session: S; attendance: { onTime: number; late: number; excused: number } }[];
  finance: { items: DashboardFine[] };
}

/**
 * Lab kelolaan: semua lab untuk Admin; untuk Aslab, lab yang memuat UID-nya di
 * `aslabIds` atau berada pada mata kuliah yang ia ampu (aturan sama dengan bulk/transfer).
 */
export function filterManagedLabs<L extends Pick<Laboratory, 'aslabIds' | 'courseId'>>(
  labs: readonly L[],
  courses: readonly Pick<Course, 'id' | 'aslabIds' | 'isActive'>[],
  profile: Pick<UserProfile, 'id' | 'role' | 'isAdmin'> | null | undefined
): L[] {
  if (!profile) return [];
  if (profile.isAdmin === true || profile.role === 'admin') return [...labs];
  const courseIds = new Set(
    courses.filter((c) => c.isActive && c.aslabIds.includes(profile.id)).map((c) => c.id)
  );
  return labs.filter(
    (lab) => lab.aslabIds?.includes(profile.id) || (!!lab.courseId && courseIds.has(lab.courseId))
  );
}

const DAY_MS = 24 * 60 * 60 * 1000;

function toDateString(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

/**
 * Rentang periode WIB. Minggu dimulai Senin. `offset` menggeser periode
 * (-1 = periode sebelumnya, 1 = berikutnya) untuk navigasi rentang.
 */
export function getPeriodRange(
  filter: DashboardPeriodFilter,
  now: Date = new Date(),
  offset = 0
): PeriodRange {
  const todayMs = Date.parse(`${getWibDateAndTime(now).today}T00:00:00Z`);

  if (filter === 'day') {
    const day = toDateString(todayMs + offset * DAY_MS);
    return { start: day, end: day };
  }

  if (filter === 'week') {
    const daysSinceMonday = (new Date(todayMs).getUTCDay() + 6) % 7;
    const startMs = todayMs + (offset * 7 - daysSinceMonday) * DAY_MS;
    return { start: toDateString(startMs), end: toDateString(startMs + 6 * DAY_MS) };
  }

  const today = new Date(todayMs);
  const year = today.getUTCFullYear();
  const month = today.getUTCMonth() + offset;
  // Date.UTC menormalkan bulan di luar 0-11; hari 0 = hari terakhir bulan sebelumnya.
  return {
    start: toDateString(Date.UTC(year, month, 1)),
    end: toDateString(Date.UTC(year, month + 1, 0)),
  };
}

function compareSchedule<S extends ActivitySession>(
  a: { session: S; date: string },
  b: { session: S; date: string }
): number {
  return (
    a.date.localeCompare(b.date) ||
    a.session.startTime.localeCompare(b.session.startTime) ||
    a.session.id.localeCompare(b.session.id)
  );
}

export function aggregateDashboard<S extends ActivitySession>(
  input: DashboardInput<S>,
  filter: DashboardPeriodFilter,
  now: Date = new Date(),
  offset = 0
): DashboardSummary<S> {
  const range = getPeriodRange(filter, now, offset);
  const inRange = (date: string) => date >= range.start && date <= range.end;
  const wib = getWibDateAndTime(now);

  const labs = input.labs.filter((lab) => lab.isActive);
  const labIds = new Set(labs.map((lab) => lab.id));

  const praktikanIds = new Set(
    input.memberships
      .filter((m) => m.isActive && m.memberRole === 'praktikan' && labIds.has(m.laboratoryId))
      .map((m) => m.userId)
  );

  const managedSessions = input.sessions.filter((s) => s.laboratoryId && labIds.has(s.laboratoryId));

  const labStatuses = labs.map((lab) => {
    const { current, next } = selectLaboratoryActivity(lab.id, managedSessions, now);
    const status: LabActivityStatus = current ? 'ongoing' : next ? 'upcoming' : 'none';
    return { lab, status, session: current ?? next };
  });

  const periodSessions = managedSessions
    .map((session) => ({ session, date: normalizeSessionDate(session.date) }))
    .filter((entry) => entry.date && inRange(entry.date))
    .sort(compareSchedule);

  const ongoing = periodSessions.filter((e) => e.session.status === 'open');
  const scheduled = periodSessions.filter((e) => e.session.status === 'scheduled');
  const closed = periodSessions.filter((e) => e.session.status === 'closed');
  const upcoming = scheduled.filter(
    (e) => e.date > wib.today || (e.date === wib.today && e.session.startTime > wib.nowTime)
  );

  const attendanceBySession = new Map<string, { onTime: number; late: number; excused: number }>();
  for (const record of input.attendance) {
    const counts = attendanceBySession.get(record.sessionId) ?? { onTime: 0, late: 0, excused: 0 };
    if (record.attendanceStatus === 'present_late') counts.late += 1;
    else if (record.attendanceStatus === 'excused') counts.excused += 1;
    else counts.onTime += 1;
    attendanceBySession.set(record.sessionId, counts);
  }

  // shortcut: periode denda memakai `sessionDate` (tanggal tagihan terbit), bukan `paidAt`; ganti bila keuangan harus per tanggal bayar.
  const fines = input.fines
    .filter((f) => labIds.has(f.laboratoryId) && inRange(f.sessionDate))
    .sort((a, b) => b.sessionDate.localeCompare(a.sessionDate) || a.id.localeCompare(b.id));
  const sumAmount = (items: DashboardFine[]) => items.reduce((total, f) => total + f.amount, 0);

  return {
    range,
    kpi: {
      labCount: labs.length,
      praktikanCount: praktikanIds.size,
      sessions: { ongoing: ongoing.length, scheduled: scheduled.length, closed: closed.length },
      fines: {
        paidAmount: sumAmount(fines.filter((f) => f.status === 'success')),
        unpaidAmount: sumAmount(fines.filter((f) => f.status === 'unpaid' || f.status === 'pending')),
      },
    },
    labStatuses,
    schedule: { ongoing: ongoing.map((e) => e.session), upcoming: upcoming.map((e) => e.session) },
    activityHistory: [...closed].reverse().map(({ session }) => ({
      session,
      attendance: attendanceBySession.get(session.id) ?? { onTime: 0, late: 0, excused: 0 },
    })),
    finance: { items: fines },
  };
}
