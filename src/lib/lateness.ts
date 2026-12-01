/**
 * Perhitungan keterlambatan presensi sebagai fungsi murni (PRD Sprint 4 bagian 7.4, BR-07, BR-08).
 *
 * File ini tidak mengimpor apa pun, supaya dapat disalin apa adanya ke `functions/src/` untuk
 * callable `submitAttendance`, dengan test yang sama (lihat `salinan-server.test.ts`).
 *
 * Aturan:
 * - batas = waktu mulai sesi (WIB) + grace period.
 * - presensi pada atau sebelum batas: `present_on_time`, tanpa denda.
 * - presensi setelah batas: `present_late`, menit terlambat dibulatkan ke atas.
 */

export type StatusKehadiran = 'present_on_time' | 'present_late' | 'excused';

export interface HasilKeterlambatan {
  status: 'present_on_time' | 'present_late';
  /** 0 bila tepat waktu; minimal 1 bila terlambat. */
  lateMinutes: number;
  isLate: boolean;
}

const MENIT_MS = 60_000;
const POLA_TANGGAL = /^\d{4}-\d{2}-\d{2}$/;
const POLA_JAM = /^([01]\d|2[0-3]):[0-5]\d$/;

/**
 * Waktu mulai sesi sebagai instan, dari tanggal `YYYY-MM-DD` dan jam `HH:mm` yang selalu WIB.
 * Offset ditulis langsung (+07:00) karena Hermes tidak menjamin data zona waktu `Intl`.
 * Mengembalikan null bila format tidak sah, supaya pemanggil bisa memilih perilaku aman.
 */
export function waktuMulaiSesi(date: string, startTime: string): Date | null {
  if (!POLA_TANGGAL.test(date) || !POLA_JAM.test(startTime)) return null;
  const hasil = new Date(`${date}T${startTime}:00+07:00`);
  if (Number.isNaN(hasil.getTime())) return null;
  // Tolak tanggal yang digeser Date, misalnya 2026-02-31 menjadi 3 Maret.
  const wib = new Date(hasil.getTime() + 7 * 60 * MENIT_MS).toISOString().slice(0, 10);
  return wib === date ? hasil : null;
}

/**
 * Tanggal sesi `YYYY-MM-DD` (WIB). Sesi disimpan sebagai string; dokumen lama yang berisi
 * Timestamp atau Date dikonversi dengan offset +7 jam, tanpa `Intl`. String kosong bila tidak sah.
 */
export function tanggalSesi(value: unknown): string {
  if (typeof value === 'string') return POLA_TANGGAL.test(value) ? value : '';
  let waktu: Date | null = null;
  if (value instanceof Date) waktu = value;
  else if (value && typeof (value as { toDate?: unknown }).toDate === 'function') {
    waktu = (value as { toDate(): Date }).toDate();
  }
  if (!waktu || Number.isNaN(waktu.getTime())) return '';
  return new Date(waktu.getTime() + 7 * 60 * MENIT_MS).toISOString().slice(0, 10);
}

/** Batas tepat waktu: waktu mulai ditambah grace period dalam menit. */
export function batasTepatWaktu(sessionStartAt: Date, gracePeriodMinutes: number): Date {
  return new Date(sessionStartAt.getTime() + gracePeriodMinutes * MENIT_MS);
}

/** Bandingkan waktu presensi dengan batas yang sudah diketahui (misalnya `lateAfter` di sesi). */
export function evaluasiTerhadapBatas(batas: Date, recordedAt: Date): HasilKeterlambatan {
  const selisih = recordedAt.getTime() - batas.getTime();
  if (selisih <= 0) return { status: 'present_on_time', lateMinutes: 0, isLate: false };
  return { status: 'present_late', lateMinutes: Math.ceil(selisih / MENIT_MS), isLate: true };
}

/** Kontrak PRD Lampiran C bagian 3: evaluasi dari waktu mulai, waktu presensi, dan grace period. */
export function evaluateAttendanceLateness(params: {
  sessionStartAt: Date;
  recordedAt: Date;
  gracePeriodMinutes: number;
}): HasilKeterlambatan {
  return evaluasiTerhadapBatas(
    batasTepatWaktu(params.sessionStartAt, params.gracePeriodMinutes),
    params.recordedAt
  );
}

/**
 * Status kehadiran dari dokumen presensi. Presensi Sprint 3 belum punya `attendanceStatus`
 * dan dibaca sebagai tepat waktu (SRS bagian 6).
 */
export function statusPresensi(data: { attendanceStatus?: unknown } | null | undefined): StatusKehadiran {
  const nilai = data?.attendanceStatus;
  return nilai === 'present_late' || nilai === 'excused' ? nilai : 'present_on_time';
}
