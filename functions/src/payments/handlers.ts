/**
 * Handler bisnis untuk endpoint pembayaran Midtrans Sandbox dan webhook (Sprint 4 - Dev 4).
 * Tidak bergantung pada Express maupun Cloud Functions agar mudah diuji unit.
 */

import type { Firestore } from 'firebase-admin/firestore';
import { FieldValue, Timestamp } from 'firebase-admin/firestore';

import {
  buildPaymentOrderId,
  createMidtransSnapTransaction,
  mapMidtransStatus,
  parseMidtransTransactionTime,
  verifyMidtransSignature,
  type CreateSnapTransactionInput,
  type CreateSnapTransactionResult,
  type MidtransWebhookPayload,
  type PaymentStatus,
} from './midtrans';

export interface HttpResponsePayload {
  status: number;
  body: Record<string, unknown>;
}

export interface CreatePaymentDeps {
  db: Firestore;
  verifyIdToken: (token: string) => Promise<{ uid: string; email?: string }>;
  serverKey: string;
  isProduction?: boolean;
  createSnap?: (
    input: CreateSnapTransactionInput
  ) => Promise<CreateSnapTransactionResult>;
  now?: () => number;
}

export interface CreatePaymentHttpRequest {
  authorizationHeader?: string;
  body?: unknown;
}

export interface PaymentNotificationTriggerInput {
  orderId: string;
  fineId: string;
  userId: string;
  sessionTitle: string;
  amount: number;
  status: 'success' | 'failed';
  transactionTime: Date | null;
}

export interface WebhookDeps {
  db: Firestore;
  serverKey: string;
  notifyPaymentStatus?: (
    input: PaymentNotificationTriggerInput
  ) => Promise<void>;
}

export interface NotifyFineDeps {
  db: Firestore;
  verifyIdToken: (token: string) => Promise<{ uid: string }>;
  notifyFineCreated: (fineId: string, fineData: Record<string, unknown>) => Promise<void>;
}

function extractBearerToken(header?: string): string | null {
  if (!header) return null;
  const match = header.match(/^Bearer\s+(.+)$/i);
  const token = match?.[1]?.trim();
  return token && token.length > 0 ? token : null;
}

function asString(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function asPositiveNumber(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0
    ? value
    : 0;
}

/**
 * Handler `POST /api/payments/create`.
 * Memverifikasi Firebase ID Token, kepemilikan tagihan, membuat transaksi Midtrans Snap,
 * dan menulis `paymentTransactions/{orderId}` + memperbarui `fines/{fineId}` menjadi `pending`.
 */
export async function handleCreatePayment(
  deps: CreatePaymentDeps,
  req: CreatePaymentHttpRequest
): Promise<HttpResponsePayload> {
  const token = extractBearerToken(req.authorizationHeader);
  if (!token) {
    return {
      status: 401,
      body: {
        code: 'UNAUTHENTICATED',
        message: 'Token autentikasi Firebase wajib disertakan.',
      },
    };
  }

  let uid = '';
  let tokenEmail = '';
  try {
    const decoded = await deps.verifyIdToken(token);
    uid = decoded.uid;
    tokenEmail = typeof decoded.email === 'string' ? decoded.email : '';
  } catch {
    return {
      status: 401,
      body: {
        code: 'UNAUTHENTICATED',
        message: 'Sesi login tidak valid atau telah berakhir.',
      },
    };
  }

  const rawBody =
    req.body && typeof req.body === 'object'
      ? (req.body as Record<string, unknown>)
      : {};
  const fineId = asString(rawBody.fineId).trim();

  if (!fineId) {
    return {
      status: 400,
      body: {
        code: 'INVALID_REQUEST',
        message: 'ID tagihan (fineId) wajib diisi.',
      },
    };
  }

  const fineRef = deps.db.collection('fines').doc(fineId);
  const fineSnap = await fineRef.get();
  if (!fineSnap.exists) {
    return {
      status: 404,
      body: {
        code: 'FINE_NOT_FOUND',
        message: 'Tagihan denda tidak ditemukan.',
      },
    };
  }

  const fineData = (fineSnap.data() ?? {}) as Record<string, unknown>;
  const ownerId = asString(fineData.userId);
  if (ownerId !== uid) {
    return {
      status: 403,
      body: {
        code: 'NOT_FINE_OWNER',
        message: 'Kamu tidak berhak membayar tagihan milik pengguna lain.',
      },
    };
  }

  if (fineData.status === 'success') {
    return {
      status: 409,
      body: {
        code: 'FINE_ALREADY_PAID',
        message: 'Tagihan ini sudah lunas.',
      },
    };
  }

  const amount = Math.round(asPositiveNumber(fineData.amount));
  if (amount <= 0) {
    return {
      status: 400,
      body: {
        code: 'INVALID_REQUEST',
        message: 'Nominal tagihan tidak valid.',
      },
    };
  }

  const sessionId = asString(fineData.sessionId);
  const sessionTitle = asString(fineData.sessionTitle).trim() || 'Praktikum';
  const customerName = asString(fineData.userName).trim() || 'Praktikan';
  const orderId = buildPaymentOrderId(fineId, deps.now ? deps.now() : Date.now());
  const createSnap = deps.createSnap ?? createMidtransSnapTransaction;

  let snap: CreateSnapTransactionResult;
  try {
    snap = await createSnap({
      orderId,
      amount,
      sessionTitle,
      customerName,
      customerEmail: tokenEmail || undefined,
      serverKey: deps.serverKey,
      isProduction: deps.isProduction === true,
    });
  } catch {
    return {
      status: 502,
      body: {
        code: 'MIDTRANS_ERROR',
        message: 'Gagal menghubungkan ke layanan pembayaran. Coba beberapa saat lagi.',
      },
    };
  }

  const txRef = deps.db.collection('paymentTransactions').doc(orderId);
  let alreadyPaidConflict = false;

  await deps.db.runTransaction(async (transaction) => {
    const latestFineSnap = await transaction.get(fineRef);
    const latestFine = (latestFineSnap.data() ?? {}) as Record<string, unknown>;

    if (latestFine.status === 'success') {
      alreadyPaidConflict = true;
      return;
    }

    transaction.set(txRef, {
      orderId,
      fineId,
      userId: uid,
      sessionId,
      sessionTitle,
      fineCreatedAt: latestFine.createdAt ?? FieldValue.serverTimestamp(),
      amount,
      status: 'pending',
      paymentType: null,
      midtransTransactionId: null,
      midtransTransactionStatus: 'pending',
      snapToken: snap.snapToken,
      snapRedirectUrl: snap.snapRedirectUrl,
      transactionTime: null,
      webhookVerifiedAt: null,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });

    transaction.update(fineRef, {
      status: 'pending',
      latestOrderId: orderId,
      updatedAt: FieldValue.serverTimestamp(),
    });
  });

  if (alreadyPaidConflict) {
    return {
      status: 409,
      body: {
        code: 'FINE_ALREADY_PAID',
        message: 'Tagihan ini sudah lunas.',
      },
    };
  }

  return {
    status: 200,
    body: {
      orderId,
      fineId,
      amount,
      status: 'pending',
      snapToken: snap.snapToken,
      snapRedirectUrl: snap.snapRedirectUrl,
    },
  };
}

/**
 * Handler `POST /api/payments/midtrans-webhook`.
 * Memverifikasi signature SHA-512, memperbarui `paymentTransactions` dan `fines` secara atomik
 * tanpa mengubah `attendance.attendanceStatus`, lalu memicu notifikasi push (idempoten).
 */
export async function handleMidtransWebhook(
  deps: WebhookDeps,
  payload: unknown
): Promise<HttpResponsePayload> {
  const data =
    payload && typeof payload === 'object'
      ? (payload as MidtransWebhookPayload)
      : {};

  if (!verifyMidtransSignature(data, deps.serverKey)) {
    return {
      status: 403,
      body: {
        code: 'WEBHOOK_INVALID_SIGNATURE',
        message: 'Signature webhook Midtrans tidak valid.',
      },
    };
  }

  const orderId = asString(data.order_id).trim();
  const nextStatus = mapMidtransStatus(
    data.transaction_status,
    data.fraud_status
  );

  if (!orderId || !nextStatus) {
    return {
      status: 200,
      body: { ok: true, ignored: true },
    };
  }

  const txRef = deps.db.collection('paymentTransactions').doc(orderId);
  const paymentType = asString(data.payment_type).trim() || null;
  const midtransTransactionId = asString(data.transaction_id).trim() || null;
  const midtransTransactionStatus =
    asString(data.transaction_status).trim() || null;
  const parsedTxTime = parseMidtransTransactionTime(data.transaction_time);

  let found = true;
  let alreadyFinalSuccess = false;
  let statusChanged = false;
  let notifyPayload: PaymentNotificationTriggerInput | null = null;

  await deps.db.runTransaction(async (transaction) => {
    const txSnap = await transaction.get(txRef);
    if (!txSnap.exists) {
      found = false;
      return;
    }

    const txData = (txSnap.data() ?? {}) as Record<string, unknown>;
    const fineId = asString(txData.fineId);
    const fineRef = fineId ? deps.db.collection('fines').doc(fineId) : null;
    const fineSnap = fineRef ? await transaction.get(fineRef) : null;
    const fineData = (fineSnap?.data() ?? {}) as Record<string, unknown>;

    const currentTxStatus = asString(txData.status) as PaymentStatus | '';
    const currentFineStatus = asString(fineData.status);

    // Tidak ada transisi mundur dari `success` (PRD 11.1 & NFR-REL-01).
    if (currentTxStatus === 'success' || currentFineStatus === 'success') {
      alreadyFinalSuccess = true;
      return;
    }

    statusChanged = currentTxStatus !== nextStatus;

    transaction.update(txRef, {
      status: nextStatus,
      paymentType,
      midtransTransactionId,
      midtransTransactionStatus,
      transactionTime: parsedTxTime
        ? Timestamp.fromDate(parsedTxTime)
        : FieldValue.serverTimestamp(),
      webhookVerifiedAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });

    if (fineRef && fineSnap?.exists) {
      const latestOrderId = asString(fineData.latestOrderId);
      const isLatestOrder = !latestOrderId || latestOrderId === orderId;

      if (nextStatus === 'success') {
        transaction.update(fineRef, {
          status: 'success',
          latestOrderId: orderId,
          paidAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp(),
        });
      } else if (isLatestOrder) {
        transaction.update(fineRef, {
          status: nextStatus,
          updatedAt: FieldValue.serverTimestamp(),
        });
      }
    }

    if (statusChanged && (nextStatus === 'success' || nextStatus === 'failed')) {
      notifyPayload = {
        orderId,
        fineId,
        userId: asString(txData.userId) || asString(fineData.userId),
        sessionTitle:
          asString(txData.sessionTitle) ||
          asString(fineData.sessionTitle) ||
          'Praktikum',
        amount: Math.round(
          asPositiveNumber(txData.amount) || asPositiveNumber(fineData.amount)
        ),
        status: nextStatus,
        transactionTime: parsedTxTime,
      };
    }
  });

  if (!found) {
    return {
      status: 404,
      body: {
        code: 'TRANSACTION_NOT_FOUND',
        message: 'Transaksi pembayaran tidak ditemukan.',
      },
    };
  }

  if (alreadyFinalSuccess) {
    return {
      status: 200,
      body: { ok: true, idempotent: true, orderId, status: 'success' },
    };
  }

  if (notifyPayload && deps.notifyPaymentStatus) {
    try {
      await deps.notifyPaymentStatus(notifyPayload);
    } catch {
      // Kegagalan push tidak boleh membatalkan 200 OK ke webhook Midtrans.
    }
  }

  return {
    status: 200,
    body: { ok: true, orderId, status: nextStatus, statusChanged },
  };
}

const STAFF_ROLES = new Set(['asisten', 'asprak', 'aslab', 'admin']);

/**
 * Handler `POST /api/payments/notify-fine`.
 * Memicu notifikasi `fine-created` secara idempoten (dedupe `fine-created:{fineId}`)
 * ketika backend dijalankan pada lingkungan serverless seperti Vercel tanpa worker permanen.
 */
export async function handleNotifyFineCreated(
  deps: NotifyFineDeps,
  req: CreatePaymentHttpRequest
): Promise<HttpResponsePayload> {
  const token = extractBearerToken(req.authorizationHeader);
  if (!token) {
    return {
      status: 401,
      body: {
        code: 'UNAUTHENTICATED',
        message: 'Token autentikasi Firebase wajib disertakan.',
      },
    };
  }

  let uid = '';
  try {
    const decoded = await deps.verifyIdToken(token);
    uid = decoded.uid;
  } catch {
    return {
      status: 401,
      body: {
        code: 'UNAUTHENTICATED',
        message: 'Sesi login tidak valid atau telah berakhir.',
      },
    };
  }

  const rawBody =
    req.body && typeof req.body === 'object'
      ? (req.body as Record<string, unknown>)
      : {};
  const fineId = asString(rawBody.fineId).trim();

  if (!fineId) {
    return {
      status: 400,
      body: {
        code: 'INVALID_REQUEST',
        message: 'ID tagihan (fineId) wajib diisi.',
      },
    };
  }

  const fineSnap = await deps.db.collection('fines').doc(fineId).get();
  if (!fineSnap.exists) {
    return {
      status: 404,
      body: {
        code: 'FINE_NOT_FOUND',
        message: 'Tagihan denda tidak ditemukan.',
      },
    };
  }

  const fineData = (fineSnap.data() ?? {}) as Record<string, unknown>;
  const ownerId = asString(fineData.userId);

  if (ownerId !== uid) {
    const callerSnap = await deps.db.collection('users').doc(uid).get();
    const callerData = (callerSnap.data() ?? {}) as Record<string, unknown>;
    const callerRole = asString(callerData.role);
    const isStaff = STAFF_ROLES.has(callerRole) || callerData.isAdmin === true;

    if (!isStaff) {
      return {
        status: 403,
        body: {
          code: 'FORBIDDEN',
          message: 'Kamu tidak berhak memicu notifikasi untuk tagihan ini.',
        },
      };
    }
  }

  await deps.notifyFineCreated(fineId, fineData);

  return {
    status: 200,
    body: { ok: true, fineId },
  };
}
