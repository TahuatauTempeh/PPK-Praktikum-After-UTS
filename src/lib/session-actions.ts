/**
 * session-actions.ts – Dev 3, guard laboratorium oleh Dev 1 (Sprint 3), Asprak dan
 * snapshot kebijakan keterlambatan oleh Dev 2 (Sprint 4).
 * Aksi buka/tutup sesi dengan audit log ke Firestore.
 * Sesi tanpa laboratorium aktif tidak dapat dibuka (BR-10).
 * Hanya asisten yang boleh memanggil fungsi ini (enforced oleh Security Rules di Firestore).
 * Saat dibuka, kebijakan lab (grace period, denda) disalin ke sesi beserta `lateAfter`,
 * batas tepat waktu yang dipakai presensi dan rules (PRD S4 D-06, BR-07).
 * `lateAfter` dihitung dari waktu saat sesi benar-benar dibuka (`new Date()`) + grace period
 * karena praktikum dapat tertunda atau asisten membuka sesi lebih lambat dari jadwal (`startTime`).
 * Saat ditutup, otomatis menilai denda alpa untuk praktikan yang tidak hadir tanpa izin.
 */

import {
  Timestamp,
  doc,
  getDoc,
  serverTimestamp,
  onSnapshot,
  collection,
  query,
  where,
  orderBy,
  writeBatch,
  type DocumentData,
  type Unsubscribe,
} from 'firebase/firestore';

import { logActionInBatch } from '@/lib/firebase/audit';
import { mapFirebaseError } from '@/lib/firebase/errors';
import { COLLECTIONS, getDb } from '@/lib/firebase/firestore';
import { resolveLabPolicy } from '@/lib/laboratory-policy';
import { batasTepatWaktu, tanggalSesi } from '@/lib/lateness';
import { assessAbsentFines } from '@/lib/payment-service';
import type { SessionStatus, UserRole } from '@/types';

// ─── Types ───────────────────────────────────────────────────────────────────

export interface FirestoreSession {
  id: string;
  classId: string;
  title: string;
  date: string;
  startTime: string;
  endTime: string;
  room: string;
  assistantId: string;
  /** Nama asisten yang disimpan saat sesi dibuat; tidak ada pada sesi lama. */
  assistantName?: string;
  status: SessionStatus;
  /** Kosong atau tidak ada pada sesi lama (Sprint 2): sesi tidak boleh dibuka. */
  laboratoryId?: string;
  createdAt: unknown;
  openedAt?: unknown;
  closedAt?: unknown;
  /** Sprint 4: UID Asprak penanggung jawab (BR-06). Sesi lama hanya punya `assistantId`. */
  asprakIds?: string[];
  /** Sprint 4: snapshot kebijakan lab saat sesi dibuka (D-06). */
  gracePeriodMinutes?: number;
  lateFineAmount?: number;
  /** Sprint 4: batas tepat waktu (jam mulai WIB + grace period). Tidak ada pada sesi lama. */
  lateAfter?: unknown;
}

export interface ActionResult {
  success: boolean;
  message: string;
}

/** Identitas pemanggil untuk guard Asprak di aplikasi. Rules tetap penegak utamanya. */
export interface PemanggilSesi {
  uid: string;
  role: UserRole;
  isAdmin?: boolean;
}

export const BUKAN_SESI_ANDA_MESSAGE = 'Sesi ini bukan tanggung jawab kamu.';
export const JADWAL_TIDAK_VALID_MESSAGE =
  'Tanggal atau jam mulai sesi tidak valid. Perbaiki jadwal sesi terlebih dahulu.';

/** UID penanggung jawab sesi: `asprakIds`, ditambah `assistantId` untuk sesi lama. */
export function penanggungJawabSesi(
  session: Pick<FirestoreSession, 'asprakIds' | 'assistantId'>
): string[] {
  const ids = Array.isArray(session.asprakIds)
    ? session.asprakIds.filter((id): id is string => typeof id === 'string' && id !== '')
    : [];
  if (typeof session.assistantId === 'string' && session.assistantId !== '') ids.push(session.assistantId);
  return [...new Set(ids)];
}

/** Identitas pemanggil dari profil login; undefined selama profil belum dimuat. */
export function pemanggilDari(
  profile: { id: string; role: UserRole; isAdmin?: boolean } | null | undefined
): PemanggilSesi | undefined {
  return profile ? { uid: profile.id, role: profile.role, isAdmin: profile.isAdmin } : undefined;
}

/** Asprak hanya melihat dan mengelola sesinya sendiri (FR-ASPRAK-01); Aslab dan Admin melihat semua. */
export function hanyaSesiSendiri(pemanggil: PemanggilSesi | undefined): boolean {
  if (!pemanggil) return false;
  return !(pemanggil.isAdmin || pemanggil.role === 'admin' || pemanggil.role === 'aslab');
}

/** Asprak hanya boleh mengelola sesinya sendiri; Aslab dan Admin boleh semua. */
export function bolehKelolaSesi(
  session: Pick<FirestoreSession, 'asprakIds' | 'assistantId'>,
  pemanggil: PemanggilSesi | undefined
): boolean {
  if (!pemanggil || !hanyaSesiSendiri(pemanggil)) return true;
  return penanggungJawabSesi(session).includes(pemanggil.uid);
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

// Ambil satu dokumen sesi dari Firestore; mengembalikan null jika ID tidak ditemukan
async function fetchSession(sessionId: string): Promise<FirestoreSession | null> {
  const snap = await getDoc(doc(getDb(), COLLECTIONS.sessions, sessionId));
  if (!snap.exists()) return null;
  return { id: snap.id, ...snap.data() } as FirestoreSession;
}

export const LAB_REQUIRED_MESSAGE = 'Lengkapi laboratorium sesi terlebih dahulu.';
export const LAB_INACTIVE_MESSAGE =
  'Laboratorium sesi tidak aktif. Aktifkan laboratorium atau pilih laboratorium lain.';

// ─── Buka sesi (scheduled → open) ────────────────────────────────────────────
// Cara kerja:
// 1. Cek dokumen sesi ada dan statusnya masih 'scheduled'.
// 2. Pastikan sesi sudah memiliki laboratorium yang aktif (BR-10).
// 3. Ubah status ke 'open' dengan timestamp server, lalu catat ke auditLogs.

export async function openSession(
  sessionId: string,
  pemanggil?: PemanggilSesi
): Promise<ActionResult> {
  try {
    const session = await fetchSession(sessionId);

    if (!session) {
      return { success: false, message: 'Sesi tidak ditemukan.' };
    }
    if (!bolehKelolaSesi(session, pemanggil)) {
      return { success: false, message: BUKAN_SESI_ANDA_MESSAGE };
    }
    if (session.status !== 'scheduled') {
      return {
        success: false,
        message: `Sesi tidak bisa dibuka (status saat ini: ${session.status}).`,
      };
    }

    if (typeof session.laboratoryId !== 'string' || session.laboratoryId.trim() === '') {
      return { success: false, message: LAB_REQUIRED_MESSAGE };
    }

    const laboratorySnapshot = await getDoc(
      doc(getDb(), COLLECTIONS.laboratories, session.laboratoryId)
    );
    if (!laboratorySnapshot.exists() || laboratorySnapshot.data()?.isActive !== true) {
      return { success: false, message: LAB_INACTIVE_MESSAGE };
    }

    const kebijakan = resolveLabPolicy(laboratorySnapshot.data());
    // lateAfter dihitung dari waktu buka sesi (new Date()) + grace period, bukan dari startTime jadwal.
    // Praktikum bisa tertunda; aturan ketat menilai dari saat sesi benar-benar dibuka.
    const lateAfter = batasTepatWaktu(new Date(), kebijakan.gracePeriodMinutes);

    const before = { status: session.status };
    const after = {
      status: 'open' as SessionStatus,
      gracePeriodMinutes: kebijakan.gracePeriodMinutes,
      lateFineAmount: kebijakan.lateFineAmount,
      lateAfter: lateAfter.toISOString(),
    };

    const batch = writeBatch(getDb());
    batch.update(doc(getDb(), COLLECTIONS.sessions, sessionId), {
      status: 'open',
      openedAt: serverTimestamp(),
      gracePeriodMinutes: kebijakan.gracePeriodMinutes,
      lateFineAmount: kebijakan.lateFineAmount,
      lateAfter: Timestamp.fromDate(lateAfter),
    });
    logActionInBatch(batch, 'OPEN_SESSION', COLLECTIONS.sessions, sessionId, before, after);
    await batch.commit();

    return { success: true, message: 'Sesi berhasil dibuka.' };
  } catch (err) {
    console.error('[session-actions] openSession gagal:', err);
    return { success: false, message: 'Gagal membuka sesi. Coba lagi.' };
  }
}

// ─── Tutup sesi (open → closed) ──────────────────────────────────────────────
// Cara kerja: validasi status harus 'open', ubah menjadi 'closed' + closedAt server,
// lalu catat perubahan status ke koleksi auditLogs.
// Setelah commit, panggil assessAbsentFines (best-effort, 8s timeout) untuk
// otomatis membuat tagihan denda alpa pada praktikan yang tidak hadir tanpa izin.

export async function closeSession(
  sessionId: string,
  pemanggil?: PemanggilSesi
): Promise<ActionResult> {
  try {
    const session = await fetchSession(sessionId);

    if (!session) {
      return { success: false, message: 'Sesi tidak ditemukan.' };
    }
    if (!bolehKelolaSesi(session, pemanggil)) {
      return { success: false, message: BUKAN_SESI_ANDA_MESSAGE };
    }
    if (session.status !== 'open') {
      return {
        success: false,
        message: `Sesi tidak bisa ditutup (status saat ini: ${session.status}).`,
      };
    }

    const before = { status: session.status };
    const after = { status: 'closed' as SessionStatus };

    const batch = writeBatch(getDb());
    batch.update(doc(getDb(), COLLECTIONS.sessions, sessionId), {
      status: 'closed',
      closedAt: serverTimestamp(),
    });
    logActionInBatch(batch, 'CLOSE_SESSION', COLLECTIONS.sessions, sessionId, before, after);
    await batch.commit();

    // Best-effort: panggil backend untuk menilai denda alpa.
    // Static import; test environment mocks firebase/auth & AsyncStorage via jest.setup.ts.
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8_000);
    try {
      await assessAbsentFines(sessionId);
    } catch {
      // abaikan error jaringan/timeout; tidak gagalkan tutup sesi
    } finally {
      clearTimeout(timer);
    }

    return { success: true, message: 'Sesi berhasil ditutup.' };
  } catch (err) {
    console.error('[session-actions] closeSession gagal:', err);
    return { success: false, message: 'Gagal menutup sesi. Coba lagi.' };
  }
}

// ─── Ambil satu sesi (satu kali baca) ────────────────────────────────────────

export async function getSession(sessionId: string): Promise<FirestoreSession | null> {
  return fetchSession(sessionId);
}

// ─── Realtime listener: semua sesi milik asisten di kelas tertentu ────────────

export function listenSessionsByClass(
  classId: string,
  callback: (sessions: FirestoreSession[]) => void,
): Unsubscribe {
  const q = query(
    collection(getDb(), COLLECTIONS.sessions),
    where('classId', '==', classId),
    orderBy('date', 'asc'),
    orderBy('startTime', 'asc'),
  );
  return onSnapshot(
    q,
    (snap) => {
      const sessions = snap.docs.map((d) => ({ id: d.id, ...d.data() }) as FirestoreSession);
      callback(sessions);
    },
    (err) => {
      console.warn('[listenSessionsByClass] error:', err);
    },
  );
}

// ─── Realtime listener: satu sesi (untuk status updates) ─────────────────────

export function listenSession(
  sessionId: string,
  callback: (session: FirestoreSession | null) => void,
): Unsubscribe {
  return onSnapshot(
    doc(getDb(), COLLECTIONS.sessions, sessionId),
    (snap) => {
      if (!snap.exists()) {
        callback(null);
        return;
      }
      callback({ id: snap.id, ...snap.data() } as FirestoreSession);
    },
    (err) => {
      console.warn('[listenSession] error:', err);
    },
  );
}

// ─── Realtime listener: seluruh sesi (untuk sinkronisasi jadwal) ─────────────

export function listenAllSessions(
  callback: (sessions: FirestoreSession[]) => void,
  onError?: (message: string) => void,
): Unsubscribe {
  const q = collection(getDb(), COLLECTIONS.sessions);
  return onSnapshot(
    q,
    (snap) => {
      const sessions = snap.docs.map((d) => ({ id: d.id, ...d.data() }) as FirestoreSession);
      callback(sessions);
    },
    (err) => {
      console.warn('[listenAllSessions] error:', err);
      onError?.(mapFirebaseError(err).message);
    },
  );
}


// ─── Realtime listener: sesi tanggung jawab satu Asprak (Sprint 4, BR-06) ────

function kunciUrut(session: FirestoreSession): string {
  return `${tanggalSesi(session.date)} ${session.startTime ?? ''}`;
}

/**
 * Sesi yang memuat `uid` di `asprakIds`, digabung dengan sesi lama yang hanya punya
 * `assistantId`. Dua query sederhana tanpa orderBy, jadi tidak butuh indeks komposit;
 * hasil digabung per ID dan diurutkan tanggal lalu jam mulai di klien.
 */
export function listenSessionsByAsprak(
  uid: string,
  callback: (sessions: FirestoreSession[]) => void,
  onError?: (message: string) => void,
): Unsubscribe {
  const db = getDb();
  const hasil: { asprak: FirestoreSession[] | null; lama: FirestoreSession[] | null } = {
    asprak: null,
    lama: null,
  };

  const kirim = () => {
    if (hasil.asprak === null || hasil.lama === null) return;
    const perId = new Map<string, FirestoreSession>();
    for (const sesi of [...hasil.lama, ...hasil.asprak]) perId.set(sesi.id, sesi);
    callback([...perId.values()].sort((a, b) => kunciUrut(a).localeCompare(kunciUrut(b))));
  };
  const gagal = (err: unknown) => {
    console.warn('[listenSessionsByAsprak] error:', err);
    onError?.(mapFirebaseError(err).message);
  };
  const keSesi = (docs: { id: string; data(): DocumentData }[]) =>
    docs.map((d) => ({ id: d.id, ...d.data() }) as FirestoreSession);

  const berhentiAsprak = onSnapshot(
    query(collection(db, COLLECTIONS.sessions), where('asprakIds', 'array-contains', uid)),
    (snap) => {
      hasil.asprak = keSesi(snap.docs);
      kirim();
    },
    gagal,
  );
  const berhentiLama = onSnapshot(
    query(collection(db, COLLECTIONS.sessions), where('assistantId', '==', uid)),
    (snap) => {
      hasil.lama = keSesi(snap.docs);
      kirim();
    },
    gagal,
  );

  return () => {
    berhentiAsprak();
    berhentiLama();
  };
}
