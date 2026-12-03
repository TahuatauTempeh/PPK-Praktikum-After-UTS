/**
 * payment-service.ts: layanan pembayaran Midtrans Sandbox (lewat backend API)
 * serta listener realtime koleksi `fines` dan `paymentTransactions` (Sprint 4 - Dev 4).
 *
 * Keamanan: tidak ada secret key Midtrans di sisi klien; klien hanya mengirim
 * Firebase ID Token ke `EXPO_PUBLIC_API_BASE_URL` dan membaca status terverifikasi
 * dari Firestore.
 */

import {
  collection,
  doc,
  onSnapshot,
  query,
  where,
  type DocumentData,
} from 'firebase/firestore';

import { getFirebaseAuth } from '@/lib/firebase/auth';
import { mapFirebaseError, type AppError } from '@/lib/firebase/errors';
import { COLLECTIONS, getDb } from '@/lib/firebase/firestore';
import { toEpochMs } from '@/lib/payment-format';
import type {
  Fine,
  FinePaymentStatus,
  PaymentCreateResult,
  PaymentStatus,
  PaymentTransaction,
  TimestampValue,
} from '@/types';

export {
  formatPaymentMethod,
  formatRupiah,
  formatTimestampWIB,
  getFineStatusMeta,
  getPaymentStatusMeta,
  toDateValue,
  toEpochMs,
  type StatusMeta,
} from '@/lib/payment-format';

function asString(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function asNumber(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

function normalizeFineStatus(value: unknown): FinePaymentStatus {
  if (
    value === 'unpaid' ||
    value === 'pending' ||
    value === 'success' ||
    value === 'failed'
  ) {
    return value;
  }
  return 'unpaid';
}

function normalizePaymentStatus(value: unknown): PaymentStatus {
  if (value === 'pending' || value === 'success' || value === 'failed') {
    return value;
  }
  return 'pending';
}

export function toFine(id: string, data: DocumentData): Fine {
  return {
    id,
    userId: asString(data.userId),
    userName: asString(data.userName),
    userNim: asString(data.userNim),
    sessionId: asString(data.sessionId),
    sessionTitle: asString(data.sessionTitle) || 'Sesi Praktikum',
    sessionDate: asString(data.sessionDate),
    classId: asString(data.classId),
    laboratoryId: asString(data.laboratoryId),
    attendanceId: data.attendanceId === null ? null : (asString(data.attendanceId) || id),
    reason: data.reason === 'absent' ? 'absent' : 'late',
    lateMinutes: asNumber(data.lateMinutes),
    amount: asNumber(data.amount),
    status: normalizeFineStatus(data.status),
    latestOrderId: typeof data.latestOrderId === 'string' ? data.latestOrderId : null,
    paidAt: (data.paidAt as TimestampValue | null) ?? null,
    createdAt: data.createdAt as TimestampValue,
    updatedAt: data.updatedAt as TimestampValue,
  };
}

export function toPaymentTransaction(
  id: string,
  data: DocumentData
): PaymentTransaction {
  return {
    orderId: asString(data.orderId) || id,
    fineId: asString(data.fineId),
    userId: asString(data.userId),
    sessionId: asString(data.sessionId),
    sessionTitle: asString(data.sessionTitle) || 'Sesi Praktikum',
    fineCreatedAt: data.fineCreatedAt as TimestampValue,
    amount: asNumber(data.amount),
    status: normalizePaymentStatus(data.status),
    paymentType: typeof data.paymentType === 'string' ? data.paymentType : null,
    midtransTransactionId:
      typeof data.midtransTransactionId === 'string'
        ? data.midtransTransactionId
        : null,
    midtransTransactionStatus:
      typeof data.midtransTransactionStatus === 'string'
        ? data.midtransTransactionStatus
        : null,
    snapToken: asString(data.snapToken),
    snapRedirectUrl: asString(data.snapRedirectUrl),
    transactionTime: (data.transactionTime as TimestampValue | null) ?? null,
    webhookVerifiedAt: (data.webhookVerifiedAt as TimestampValue | null) ?? null,
    createdAt: data.createdAt as TimestampValue,
    updatedAt: data.updatedAt as TimestampValue,
  };
}

/**
 * Mendengarkan seluruh tagihan denda milik praktikan secara realtime (terurut terbaru).
 */
export function listenMyFines(
  userId: string,
  onChange: (fines: Fine[]) => void,
  onError?: (error: AppError) => void
): () => void {
  if (!userId) {
    onChange([]);
    return () => undefined;
  }

  const q = query(
    collection(getDb(), COLLECTIONS.fines),
    where('userId', '==', userId)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs
        .map((docSnap) => toFine(docSnap.id, docSnap.data()))
        .sort((a, b) => toEpochMs(b.createdAt) - toEpochMs(a.createdAt));
      onChange(items);
    },
    (error) => {
      onError?.(mapFirebaseError(error));
    }
  );
}

/**
 * Mendengarkan satu dokumen tagihan denda secara realtime.
 */
export function listenFineById(
  fineId: string,
  onChange: (fine: Fine | null) => void,
  onError?: (error: AppError) => void
): () => void {
  if (!fineId) {
    onChange(null);
    return () => undefined;
  }

  const ref = doc(getDb(), COLLECTIONS.fines, fineId);
  return onSnapshot(
    ref,
    (snapshot) => {
      if (!snapshot.exists()) {
        onChange(null);
        return;
      }
      onChange(toFine(snapshot.id, snapshot.data()));
    },
    (error) => {
      onError?.(mapFirebaseError(error));
    }
  );
}

/**
 * Mendengarkan riwayat transaksi pembayaran milik praktikan secara realtime dari Firestore.
 */
export function listenMyPaymentTransactions(
  userId: string,
  onChange: (transactions: PaymentTransaction[]) => void,
  onError?: (error: AppError) => void
): () => void {
  if (!userId) {
    onChange([]);
    return () => undefined;
  }

  const q = query(
    collection(getDb(), COLLECTIONS.paymentTransactions),
    where('userId', '==', userId)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs
        .map((docSnap) => toPaymentTransaction(docSnap.id, docSnap.data()))
        .sort(
          (a, b) =>
            toEpochMs(b.transactionTime ?? b.createdAt) -
            toEpochMs(a.transactionTime ?? a.createdAt)
        );
      onChange(items);
    },
    (error) => {
      onError?.(mapFirebaseError(error));
    }
  );
}

export interface CreateFinePaymentOptions {
  apiBaseUrl?: string;
  fetchFn?: typeof fetch;
}

type FailureCode = Extract<PaymentCreateResult, { ok: false }>['code'];

function mapErrorCode(raw: unknown, status: number): FailureCode {
  if (
    raw === 'UNAUTHENTICATED' ||
    raw === 'FINE_NOT_FOUND' ||
    raw === 'NOT_FINE_OWNER' ||
    raw === 'FINE_ALREADY_PAID' ||
    raw === 'NETWORK' ||
    raw === 'MIDTRANS_ERROR'
  ) {
    return raw;
  }
  if (status === 401) return 'UNAUTHENTICATED';
  if (status === 403) return 'NOT_FINE_OWNER';
  if (status === 404) return 'FINE_NOT_FOUND';
  if (status === 409) return 'FINE_ALREADY_PAID';
  if (status >= 500) return 'MIDTRANS_ERROR';
  return 'UNKNOWN';
}

/**
 * Meminta backend membuat transaksi Midtrans Snap Sandbox untuk `fineId`.
 */
export async function createFinePayment(
  fineId: string,
  options: CreateFinePaymentOptions = {}
): Promise<PaymentCreateResult> {
  const baseUrl = (
    options.apiBaseUrl ??
    process.env.EXPO_PUBLIC_API_BASE_URL ??
    ''
  )
    .trim()
    .replace(/\/+$/, '');

  if (!baseUrl) {
    return {
      ok: false,
      code: 'MIDTRANS_ERROR',
      message:
        'Alamat backend pembayaran (EXPO_PUBLIC_API_BASE_URL) belum dikonfigurasi.',
    };
  }

  const currentUser = getFirebaseAuth().currentUser;
  if (!currentUser) {
    return {
      ok: false,
      code: 'UNAUTHENTICATED',
      message: 'Sesi login sudah berakhir. Silakan masuk lagi.',
    };
  }

  let idToken: string;
  try {
    idToken = await currentUser.getIdToken();
  } catch {
    return {
      ok: false,
      code: 'UNAUTHENTICATED',
      message: 'Gagal memverifikasi sesi login. Silakan masuk lagi.',
    };
  }

  const fetchFn = options.fetchFn ?? fetch;

  try {
    const response = await fetchFn(`${baseUrl}/api/payments/create`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({ fineId }),
    });

    const data = (await response.json().catch(() => ({}))) as Record<
      string,
      unknown
    >;

    if (!response.ok) {
      const code = mapErrorCode(data.code, response.status);
      const message =
        typeof data.message === 'string' && data.message.trim()
          ? data.message
          : code === 'FINE_ALREADY_PAID'
            ? 'Tagihan ini sudah lunas.'
            : 'Gagal membuat transaksi pembayaran. Coba beberapa saat lagi.';
      return { ok: false, code, message };
    }

    const orderId = asString(data.orderId);
    const snapRedirectUrl = asString(data.snapRedirectUrl);
    const snapToken = asString(data.snapToken);

    if (!orderId || !snapRedirectUrl || !snapToken) {
      return {
        ok: false,
        code: 'MIDTRANS_ERROR',
        message: 'Respons layanan pembayaran tidak lengkap.',
      };
    }

    return {
      ok: true,
      orderId,
      snapRedirectUrl,
      snapToken,
    };
  } catch {
    return {
      ok: false,
      code: 'NETWORK',
      message: 'Koneksi bermasalah. Periksa jaringan lalu coba lagi.',
    };
  }
}

async function postAuthorizedBackend(
  path: string,
  payload: Record<string, unknown>,
  options: CreateFinePaymentOptions = {}
): Promise<boolean> {
  const baseUrl = (
    options.apiBaseUrl ??
    process.env.EXPO_PUBLIC_API_BASE_URL ??
    ''
  )
    .trim()
    .replace(/\/+$/, '');

  const currentUser = getFirebaseAuth().currentUser;
  if (!baseUrl || !currentUser) return false;

  // Pakai AbortController manual karena AbortSignal.timeout belum dijamin tersedia di Hermes Android.
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8_000);

  try {
    const idToken = await currentUser.getIdToken();
    const fetchFn = options.fetchFn ?? fetch;
    const response = await fetchFn(`${baseUrl}${path}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    return response.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Memicu pengiriman notifikasi `fine-created` lewat backend (serverless Vercel).
 * Bersifat idempoten (dedupe `fine-created:{fineId}`) dan best-effort agar tidak
 * menggagalkan alur presensi bila jaringan push sedang bermasalah.
 */
export async function notifyFineCreated(
  fineId: string,
  options: CreateFinePaymentOptions = {}
): Promise<boolean> {
  if (!fineId) return false;
  return postAuthorizedBackend('/api/payments/notify-fine', { fineId }, options);
}

/**
 * Meminta backend menilai praktikan yang tidak hadir setelah sesi ditutup
 * untuk otomatis membuatkan tagihan denda dan mengirim push notification `fine-created`.
 */
export async function assessAbsentFines(
  sessionId: string,
  options: CreateFinePaymentOptions = {}
): Promise<boolean> {
  if (!sessionId) return false;
  return postAuthorizedBackend(
    '/api/payments/assess-absent-fines',
    { sessionId },
    options
  );
}

/**
 * Meminta backend menilai apakah penolakan izin pada sesi yang sudah tutup
 * perlu menerbitkan tagihan denda alpa. Perubahan izin disetujui menjadi `excused`
 * kini ditangani atomik di transaksi Firestore `tinjauIzin`.
 */
export async function assessRejectedPermissionFine(
  permissionId: string,
  options: CreateFinePaymentOptions = {}
): Promise<boolean> {
  if (!permissionId) return false;
  return postAuthorizedBackend(
    '/api/payments/assess-rejected-fine',
    { permissionId },
    options
  );
}