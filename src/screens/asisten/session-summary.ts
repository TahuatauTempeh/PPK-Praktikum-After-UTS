import type { AttendanceDoc } from '@/lib/attendance-service';
import type { Enrollment } from '@/types';

/** Ringkasan kehadiran satu sesi; penyebut hanya peserta yang terdaftar di kelas. */
export function summarizeAttendance(
  attendance: readonly AttendanceDoc[],
  enrollments: readonly Enrollment[],
  classId: string,
) {
  const roster = new Set(
    enrollments.filter((item) => item.classId === classId).map((item) => item.userId),
  );
  const diRoster = attendance.filter((item) => roster.has(item.userId));
  // Sprint 4: izin disetujui (excused) bukan hadir (BR-11).
  const present = diRoster.filter((item) => item.attendanceStatus !== 'excused').length;
  const late = diRoster.filter((item) => item.attendanceStatus === 'present_late').length;
  const excused = diRoster.filter((item) => item.attendanceStatus === 'excused').length;
  const total = roster.size;
  return { present, late, excused, total, percent: total ? Math.round((present / total) * 100) : null };
}
