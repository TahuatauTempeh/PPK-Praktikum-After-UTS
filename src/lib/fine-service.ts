/**
 * Layanan koleksi fines: tagihan denda keterlambatan presensi (PRD Sprint 4 bagian 7.4, BR-08, BR-09).
 *
 * ID dokumen selalu `{sessionId}_{uid}`, sama dengan ID presensi, sehingga satu kejadian terlambat
 * hanya bisa punya satu tagihan walau ada percobaan ulang. Tagihan dibuat di transaksi presensi
 * (`attendance-fallback.ts`), bukan dari layar. Layanan ini tidak pernah mengubah status bayar:
 * `pending`, `success`, dan `failed` hanya ditulis backend pembayaran (D-09).
 */

import {
  Timestamp,
  collection,
  doc,
  getDoc,
  onSnapshot,
  query,
  where,
  type DocumentData,
  type DocumentSnapshot,
  type Unsubscribe,
} from 'firebase/firestore';

import { mapFirebaseError } from '@/lib/firebase/errors';
import { COLLECTIONS, getDb } from '@/lib/firebase/firestore';
import type { Fine, FinePaymentStatus } from '@/types';

/** ID tagihan sama dengan ID presensi: satu tagihan per kejadian terlambat. */
export function fineIdFor(sessionId: string, userId: string): string {
  return `${sessionId}_${userId}`;
}

export interface DataTagihanBaru {
  sessionId: string;
  userId: string;
  userName: string;
  userNim: string;
  sessionTitle: string;
  sessionDate: string;
  classId: string;
  laboratoryId: string;
  lateMinutes: number;
  amount: number;
}

/**
 * Isi dokumen tagihan baru. `waktu` adalah nilai waktu server dari pemanggil
 * (`serverTimestamp()` di klien), supaya fungsi ini tetap murni dan mudah dites.
 */
export function buildFineDoc(data: DataTagihanBaru, waktu: unknown): Record<string, unknown> {
  const id = fineIdFor(data.sessionId, data.userId);
  return {
    userId: data.userId,
    userName: data.userName,
    userNim: data.userNim,
    sessionId: data.sessionId,
    sessionTitle: data.sessionTitle,
    sessionDate: data.sessionDate,
    classId: data.classId,
    laboratoryId: data.laboratoryId,
    attendanceId: id,
    lateMinutes: data.lateMinutes,
    amount: data.amount,
    status: 'unpaid',
    latestOrderId: null,
    paidAt: null,
    createdAt: waktu,
    updatedAt: waktu,
  };
}

const STATUS_BAYAR: readonly FinePaymentStatus[] = ['unpaid', 'pending', 'success', 'failed'];

function teks(nilai: unknown): string {
  return typeof nilai === 'string' ? nilai : '';
}

function angka(nilai: unknown): number {
  return typeof nilai === 'number' && Number.isFinite(nilai) ? nilai : 0;
}

function waktuAtauNull(nilai: unknown): Timestamp | null {
  return nilai instanceof Timestamp ? nilai : null;
}

export function toFine(snapshot: DocumentSnapshot<DocumentData>): Fine {
  const data = snapshot.data() ?? {};
  // Waktu server yang belum terkonfirmasi (null di snapshot lokal) diperkirakan dengan jam perangkat.
  const createdAt = waktuAtauNull(data.createdAt) ?? new Date();
  return {
    id: snapshot.id,
    userId: teks(data.userId),
    userName: teks(data.userName),
    userNim: teks(data.userNim),
    sessionId: teks(data.sessionId),
    sessionTitle: teks(data.sessionTitle),
    sessionDate: teks(data.sessionDate),
    classId: teks(data.classId),
    laboratoryId: teks(data.laboratoryId),
    attendanceId: teks(data.attendanceId) || snapshot.id,
    lateMinutes: angka(data.lateMinutes),
    amount: angka(data.amount),
    status: STATUS_BAYAR.includes(data.status) ? data.status : 'unpaid',
    latestOrderId: typeof data.latestOrderId === 'string' ? data.latestOrderId : null,
    paidAt: waktuAtauNull(data.paidAt),
    createdAt,
    updatedAt: waktuAtauNull(data.updatedAt) ?? createdAt,
  };
}

function keMillis(nilai: Fine['createdAt']): number {
  if (nilai instanceof Timestamp) return nilai.toMillis();
  if (nilai instanceof Date) return nilai.getTime();
  return 0;
}

/** Terbaru dulu. */
function urutkanTerbaru(daftar: Fine[]): Fine[] {
  return [...daftar].sort((a, b) => keMillis(b.createdAt) - keMillis(a.createdAt));
}

/** Pesan galat yang aman ditampilkan. */
export function pesanGalatDenda(error: unknown): string {
  return mapFirebaseError(error).message;
}

/** Satu tagihan; null bila tidak ada. */
export async function getFine(fineId: string): Promise<Fine | null> {
  const snap = await getDoc(doc(getDb(), COLLECTIONS.fines, fineId));
  return snap.exists() ? toFine(snap) : null;
}

/**
 * Tagihan milik satu praktikan, realtime. Query per userId supaya rules baca pemilik berlaku.
 * Diurutkan di klien agar tidak butuh indeks komposit.
 */
export function listenMyFines(
  userId: string,
  onData: (daftar: Fine[]) => void,
  onError: (pesan: string) => void
): Unsubscribe {
  return onSnapshot(
    query(collection(getDb(), COLLECTIONS.fines), where('userId', '==', userId)),
    (hasil) => onData(urutkanTerbaru(hasil.docs.map(toFine))),
    (error) => onError(pesanGalatDenda(error))
  );
}

/** Tagihan satu sesi untuk Asprak, realtime. */
export function listenSessionFines(
  sessionId: string,
  onData: (daftar: Fine[]) => void,
  onError: (pesan: string) => void
): Unsubscribe {
  return onSnapshot(
    query(collection(getDb(), COLLECTIONS.fines), where('sessionId', '==', sessionId)),
    (hasil) => onData(urutkanTerbaru(hasil.docs.map(toFine))),
    (error) => onError(pesanGalatDenda(error))
  );
}

/** Nominal rupiah tanpa desimal, misalnya `Rp10.000`. Ditulis manual karena Intl di Hermes terbatas. */
export function formatRupiah(nominal: number): string {
  const bulat = Math.max(0, Math.round(nominal));
  return `Rp${String(bulat).replace(/\B(?=(\d{3})+(?!\d))/g, '.')}`;
}
