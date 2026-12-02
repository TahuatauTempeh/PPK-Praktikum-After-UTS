/**
 * Ringkasan presensi satu sesi untuk Asprak dan rekap (PRD Sprint 4 bagian 7.3, 8.4).
 * Fungsi murni: menggabungkan roster kelas dengan dokumen presensi menjadi empat status.
 */

import { statusPresensi, type StatusKehadiran } from '@/lib/lateness';

export type StatusBaris = StatusKehadiran | 'belum';

export interface PresensiMasuk {
  id: string;
  userId: string;
  userName: string;
  userNim?: string;
  recordedAt?: unknown;
  attendanceStatus?: unknown;
  lateMinutes?: unknown;
  fineId?: unknown;
}

export interface PesertaKelas {
  userId: string;
  userName: string;
}

export interface BarisPresensi {
  userId: string;
  userName: string;
  userNim: string;
  status: StatusBaris;
  lateMinutes: number;
  fineId: string | null;
  recordedAt: unknown;
}

export interface RingkasanPresensi {
  tepatWaktu: number;
  terlambat: number;
  izin: number;
  belumHadir: number;
  /** Jumlah peserta: roster kelas, ditambah pencatat presensi yang tidak ada di roster. */
  total: number;
  /** Hadir = tepat waktu + terlambat. Izin tidak dihitung hadir (BR-11). */
  hadir: number;
  baris: BarisPresensi[];
}

export const LABEL_STATUS: Record<StatusBaris, string> = {
  present_on_time: 'Tepat Waktu',
  present_late: 'Terlambat',
  excused: 'Izin (Bebas Denda)',
  belum: 'Belum Hadir',
};

/** Setelah sesi ditutup, praktikan yang belum presensi sudah pasti tidak hadir. */
export function labelStatus(status: StatusBaris, sesiDitutup: boolean): string {
  return status === 'belum' && sesiDitutup ? 'Tidak Hadir' : LABEL_STATUS[status];
}

const URUTAN: Record<StatusBaris, number> = {
  present_late: 0,
  present_on_time: 1,
  excused: 2,
  belum: 3,
};

function angka(nilai: unknown): number {
  return typeof nilai === 'number' && Number.isFinite(nilai) ? nilai : 0;
}

export function ringkasPresensi(
  presensi: readonly PresensiMasuk[],
  peserta: readonly PesertaKelas[]
): RingkasanPresensi {
  const perUser = new Map<string, BarisPresensi>();

  for (const orang of peserta) {
    perUser.set(orang.userId, {
      userId: orang.userId,
      userName: orang.userName,
      userNim: '',
      status: 'belum',
      lateMinutes: 0,
      fineId: null,
      recordedAt: null,
    });
  }

  for (const doc of presensi) {
    const status = statusPresensi(doc);
    perUser.set(doc.userId, {
      userId: doc.userId,
      userName: doc.userName || perUser.get(doc.userId)?.userName || '',
      userNim: doc.userNim ?? '',
      status,
      lateMinutes: status === 'present_late' ? angka(doc.lateMinutes) : 0,
      fineId: typeof doc.fineId === 'string' ? doc.fineId : null,
      recordedAt: doc.recordedAt ?? null,
    });
  }

  const baris = [...perUser.values()].sort(
    (a, b) => URUTAN[a.status] - URUTAN[b.status] || a.userName.localeCompare(b.userName, 'id')
  );
  const hitung = (status: StatusBaris) => baris.filter((item) => item.status === status).length;
  const tepatWaktu = hitung('present_on_time');
  const terlambat = hitung('present_late');

  return {
    tepatWaktu,
    terlambat,
    izin: hitung('excused'),
    belumHadir: hitung('belum'),
    total: baris.length,
    hadir: tepatWaktu + terlambat,
    baris,
  };
}
