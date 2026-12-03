/** Tipe dan helper tampilan sesi Asisten. Data berasal dari Firestore. */
export type SessionStatus = 'pending' | 'open' | 'closed';
export type AssistantSession = {
  id: string;
  /** Kode praktikum, mis. C2. */
  code: string;
  course: string;
  topic: string;
  className: string;
  date: string;
  startTime: string;
  endTime: string;
  room: string;
  status: SessionStatus;
  participantIds: readonly string[];
  closedAt?: string;
  closedBy?: string;
};
export type AssistantAttendance = {
  sessionId: string;
  participantId: string;
  recordedAt: string;
  /** Sprint 4: tidak ada berarti tepat waktu (presensi lama). */
  status?: 'present_on_time' | 'present_late' | 'excused';
};
export type AssistantParticipant = { id: string; name: string };
export const statusLabels: Record<SessionStatus, string> = {
  pending: 'Belum dibuka', open: 'Dibuka', closed: 'Ditutup',
};

/** Jumlah peserta terdaftar yang hadir (tepat waktu atau terlambat). Izin tidak dihitung hadir (BR-11). */
export function countAttendance(session: AssistantSession, attendance: readonly AssistantAttendance[]) {
  const registered = new Set(session.participantIds);
  return new Set(attendance.filter(item =>
    item.sessionId === session.id && registered.has(item.participantId) && item.status !== 'excused',
  ).map(item => item.participantId)).size;
}

/** Jumlah peserta terdaftar dengan status tertentu di satu sesi (Sprint 4). */
export function countStatus(
  session: AssistantSession,
  attendance: readonly AssistantAttendance[],
  status: 'present_late' | 'excused',
) {
  const registered = new Set(session.participantIds);
  return new Set(attendance.filter(item =>
    item.sessionId === session.id && registered.has(item.participantId) && item.status === status,
  ).map(item => item.participantId)).size;
}
