/**
 * Handler notifikasi yang tidak bergantung pada runtime Cloud Functions.
 * Dipakai oleh trigger Firestore di `notifications.ts` dan worker Heroku di `worker.ts`.
 */

import type { Firestore } from 'firebase-admin/firestore';
import { FieldValue } from 'firebase-admin/firestore';

import {
  ANDROID_CHANNEL_ID,
  buildDedupeKey,
  buildFineCreatedBody,
  buildPaymentFailedBody,
  buildPaymentSuccessBody,
  buildPermissionBody,
  buildScheduleChangedBody,
  buildSessionOpenBody,
  claimNotificationLog,
  cleanInvalidTokens,
  getClassName,
  getEnrolledPractikan,
  getSessionSummary,
  getUserPushToken,
  getUpdateTime,
  isScheduleChanged,
  sendExpoPushMessages,
  type ExpoPushMessage,
  type PushResult,
} from './notification-helpers';

export interface SnapshotLike {
  data(): Record<string, unknown> | undefined;
  updateTime?: {
    toDate(): Date;
  };
}

export interface FirestoreCreateEvent<TParams> {
  data?: SnapshotLike;
  params: TParams;
  time?: string;
}

export interface FirestoreUpdateEvent<TParams> {
  data?: {
    before: SnapshotLike;
    after: SnapshotLike;
  };
  params: TParams;
  time?: string;
}

export type SendPushMessages = (messages: ExpoPushMessage[]) => Promise<PushResult>;

function asString(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function errorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : 'Terjadi kesalahan saat memproses notifikasi.';
}

/**
 * Trigger saat dokumen sesi diperbarui (sesi dibuka atau jadwal berubah).
 * Diekspor terpisah agar bisa diuji tanpa Firebase runtime.
 */
export async function handleSessionUpdated(
  db: Firestore,
  event: FirestoreUpdateEvent<{ sessionId: string }>,
  send: SendPushMessages = sendExpoPushMessages
): Promise<void> {
  const change = event.data;
  if (!change) return;

  const before = change.before.data() ?? {};
  const after = change.after.data() ?? {};
  const sessionId = event.params.sessionId;

  let eventType: 'session-open' | 'session-schedule-changed' | null = null;

  if (before.status !== 'open' && after.status === 'open') {
    eventType = 'session-open';
  } else if (isScheduleChanged(before, after)) {
    eventType = 'session-schedule-changed';
  }

  if (!eventType) return;

  const updateTime = getUpdateTime(change.after, event.time);
  const dedupeKey = buildDedupeKey(eventType, sessionId, updateTime);
  const logRef = db.collection('notificationLogs').doc(dedupeKey);
  const claimed = await claimNotificationLog(db, logRef, {
    eventType,
    sourceCollection: 'sessions',
    sourceId: sessionId,
  });
  if (!claimed) return;

  let deliveryStarted = false;

  try {
    const classId = asString(after.classId) || asString(before.classId);
    const participants = await getEnrolledPractikan(db, classId);
    const recipientIds = participants.map((participant) => participant.uid);
    const validTokens = participants.filter(
      (participant): participant is { uid: string; token: string } =>
        Boolean(participant.token)
    );

    if (validTokens.length === 0) {
      await logRef.set(
        {
          recipientIds,
          successCount: 0,
          failureCount: 0,
          invalidTokens: [],
          status: 'skipped',
          error: null,
          completedAt: FieldValue.serverTimestamp(),
        },
        { merge: true }
      );
      return;
    }

    const className = eventType === 'session-open' ? await getClassName(db, classId) : null;
    const title = asString(after.title).trim() || 'Praktikum';
    const startTime = asString(after.startTime);
    const endTime = asString(after.endTime);
    const room = asString(after.room);
    const body =
      eventType === 'session-open'
        ? buildSessionOpenBody({ title, className, startTime, endTime, room })
        : buildScheduleChangedBody({
            title,
            date: after.date,
            startTime,
            endTime,
            room,
          });
    const notificationTitle =
      eventType === 'session-open'
        ? 'Sesi praktikum dibuka'
        : 'Jadwal praktikum berubah';
    const url =
      eventType === 'session-open'
        ? `/praktikan/presensi/${sessionId}`
        : `/praktikan/sesi/${sessionId}`;

    const messages: ExpoPushMessage[] = validTokens.map(({ token }) => ({
      to: token,
      title: notificationTitle,
      body,
      sound: 'default',
      channelId: ANDROID_CHANNEL_ID,
      data: {
        type: eventType,
        sessionId,
        url,
      },
    }));

    deliveryStarted = true;
    const pushResult = await send(messages);

    let cleanupError: string | null = null;
    if (pushResult.invalidTokens.length > 0) {
      try {
        await cleanInvalidTokens(db, pushResult.invalidTokens);
      } catch (error) {
        cleanupError = errorMessage(error);
      }
    }

    const finalStatus =
      pushResult.successCount > 0
        ? pushResult.failureCount === 0
          ? 'sent'
          : 'partial'
        : 'failed';

    await logRef.set(
      {
        recipientIds,
        successCount: pushResult.successCount,
        failureCount: pushResult.failureCount,
        invalidTokens: pushResult.invalidTokens,
        status: finalStatus,
        error: cleanupError,
        completedAt: FieldValue.serverTimestamp(),
      },
      { merge: true }
    );
  } catch (error) {
    const message = errorMessage(error);
    await logRef
      .set(
        {
          status: deliveryStarted ? 'processing' : 'failed',
          error: message,
          completedAt: FieldValue.serverTimestamp(),
        },
        { merge: true }
      )
      .catch(() => undefined);
    throw error;
  }
}

/**
 * Trigger saat peninjauan izin diputuskan (disetujui atau ditolak).
 * Diekspor terpisah agar bisa diuji tanpa Firebase runtime.
 */
export async function handlePermissionReviewed(
  db: Firestore,
  event: FirestoreUpdateEvent<{ requestId: string }>,
  send: SendPushMessages = sendExpoPushMessages
): Promise<void> {
  const change = event.data;
  if (!change) return;

  const before = change.before.data() ?? {};
  const after = change.after.data() ?? {};
  const requestId = event.params.requestId;

  let eventType: 'permission-approved' | 'permission-rejected' | null = null;

  if (before.status === 'pending' && after.status === 'approved') {
    eventType = 'permission-approved';
  } else if (before.status === 'pending' && after.status === 'rejected') {
    eventType = 'permission-rejected';
  }

  if (!eventType) return;

  const updateTime = getUpdateTime(change.after, event.time);
  const dedupeKey = buildDedupeKey(eventType, requestId, updateTime);
  const logRef = db.collection('notificationLogs').doc(dedupeKey);
  const claimed = await claimNotificationLog(db, logRef, {
    eventType,
    sourceCollection: 'permissionRequests',
    sourceId: requestId,
  });
  if (!claimed) return;

  let deliveryStarted = false;

  try {
    const userId = asString(after.userId) || asString(before.userId);
    const userTarget = await getUserPushToken(db, userId);
    const recipientIds = userId ? [userId] : [];

    if (!userTarget?.token) {
      await logRef.set(
        {
          recipientIds,
          successCount: 0,
          failureCount: 0,
          invalidTokens: [],
          status: 'skipped',
          error: null,
          completedAt: FieldValue.serverTimestamp(),
        },
        { merge: true }
      );
      return;
    }

    const sessionId = asString(after.sessionId) || asString(before.sessionId);
    const session = await getSessionSummary(db, sessionId);
    const note = asString(after.reviewNote).trim() || null;
    const body = buildPermissionBody({
      approved: eventType === 'permission-approved',
      session,
      note,
    });
    const title =
      eventType === 'permission-approved' ? 'Izin disetujui' : 'Izin ditolak';

    const messages: ExpoPushMessage[] = [
      {
        to: userTarget.token,
        title,
        body,
        sound: 'default',
        channelId: ANDROID_CHANNEL_ID,
        data: {
          type: eventType,
          permissionId: requestId,
          url: '/(praktikan)/izin',
        },
      },
    ];

    deliveryStarted = true;
    const pushResult = await send(messages);

    let cleanupError: string | null = null;
    if (pushResult.invalidTokens.length > 0) {
      try {
        await cleanInvalidTokens(db, pushResult.invalidTokens);
      } catch (error) {
        cleanupError = errorMessage(error);
      }
    }

    await logRef.set(
      {
        recipientIds,
        successCount: pushResult.successCount,
        failureCount: pushResult.failureCount,
        invalidTokens: pushResult.invalidTokens,
        status: pushResult.successCount > 0 ? 'sent' : 'failed',
        error: cleanupError,
        completedAt: FieldValue.serverTimestamp(),
      },
      { merge: true }
    );
  } catch (error) {
    const message = errorMessage(error);
    await logRef
      .set(
        {
          status: deliveryStarted ? 'processing' : 'failed',
          error: message,
          completedAt: FieldValue.serverTimestamp(),
        },
        { merge: true }
      )
      .catch(() => undefined);
    throw error;
  }
}

function asNumber(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

function toDateOrNull(value: unknown): Date | null {
  if (value instanceof Date) return value;
  if (value && typeof value === 'object') {
    const candidate = value as { toDate?: () => Date };
    if (typeof candidate.toDate === 'function') {
      try {
        return candidate.toDate();
      } catch {
        return null;
      }
    }
  }
  if (typeof value === 'string' && value.trim()) {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  return null;
}

async function sendSingleUserNotification(params: {
  db: Firestore;
  dedupeKey: string;
  eventType: 'fine-created' | 'payment-success' | 'payment-failed';
  sourceCollection: 'fines' | 'paymentTransactions';
  sourceId: string;
  userId: string;
  title: string;
  body: string;
  data: Record<string, unknown>;
  send: SendPushMessages;
}): Promise<void> {
  const { db, dedupeKey, eventType, sourceCollection, sourceId, userId, title, body, data, send } =
    params;

  const logRef = db.collection('notificationLogs').doc(dedupeKey);
  const claimed = await claimNotificationLog(db, logRef, {
    eventType,
    sourceCollection,
    sourceId,
  });
  if (!claimed) return;

  let deliveryStarted = false;

  try {
    const userTarget = await getUserPushToken(db, userId);
    const recipientIds = userId ? [userId] : [];

    if (!userTarget?.token) {
      await logRef.set(
        {
          recipientIds,
          successCount: 0,
          failureCount: 0,
          invalidTokens: [],
          status: 'skipped',
          error: null,
          completedAt: FieldValue.serverTimestamp(),
        },
        { merge: true }
      );
      return;
    }

    const messages: ExpoPushMessage[] = [
      {
        to: userTarget.token,
        title,
        body,
        sound: 'default',
        channelId: ANDROID_CHANNEL_ID,
        data,
      },
    ];

    deliveryStarted = true;
    const pushResult = await send(messages);

    let cleanupError: string | null = null;
    if (pushResult.invalidTokens.length > 0) {
      try {
        await cleanInvalidTokens(db, pushResult.invalidTokens);
      } catch (error) {
        cleanupError = errorMessage(error);
      }
    }

    await logRef.set(
      {
        recipientIds,
        successCount: pushResult.successCount,
        failureCount: pushResult.failureCount,
        invalidTokens: pushResult.invalidTokens,
        status: pushResult.successCount > 0 ? 'sent' : 'failed',
        error: cleanupError,
        completedAt: FieldValue.serverTimestamp(),
      },
      { merge: true }
    );
  } catch (error) {
    const message = errorMessage(error);
    await logRef
      .set(
        {
          status: deliveryStarted ? 'processing' : 'failed',
          error: message,
          completedAt: FieldValue.serverTimestamp(),
        },
        { merge: true }
      )
      .catch(() => undefined);
    throw error;
  }
}

/**
 * Trigger saat dokumen tagihan denda baru dibuat (`fines/{fineId}`).
 * Dedupe key: `fine-created:{fineId}` sesuai PRD Lampiran A Bagian 7.
 */
export async function handleFineCreated(
  db: Firestore,
  event: FirestoreCreateEvent<{ fineId: string }>,
  send: SendPushMessages = sendExpoPushMessages
): Promise<void> {
  const snapshot = event.data;
  if (!snapshot) return;

  const data = snapshot.data() ?? {};
  const fineId = event.params.fineId;
  const userId = asString(data.userId);
  if (!userId) return;

  const sessionTitle = asString(data.sessionTitle).trim() || 'Praktikum';
  const lateMinutes = asNumber(data.lateMinutes);
  const amount = asNumber(data.amount);

  await sendSingleUserNotification({
    db,
    dedupeKey: `fine-created:${fineId}`,
    eventType: 'fine-created',
    sourceCollection: 'fines',
    sourceId: fineId,
    userId,
    title: 'Tagihan denda keterlambatan',
    body: buildFineCreatedBody({ sessionTitle, lateMinutes, amount }),
    data: {
      type: 'fine-created',
      fineId,
      url: `/praktikan/tagihan/${fineId}`,
    },
    send,
  });
}

export interface PaymentStatusNotificationInput {
  orderId: string;
  fineId: string;
  userId: string;
  sessionTitle: string;
  amount: number;
  status: 'success' | 'failed';
  transactionTime?: Date | null;
}

/**
 * Mengirim notifikasi push pembayaran (`payment-success` / `payment-failed`)
 * dengan dedupe key `payment-success:{orderId}` atau `payment-failed:{orderId}`.
 */
export async function notifyPaymentTransactionStatus(
  db: Firestore,
  input: PaymentStatusNotificationInput,
  send: SendPushMessages = sendExpoPushMessages
): Promise<void> {
  if (!input.userId || !input.orderId) return;

  const isSuccess = input.status === 'success';
  const eventType = isSuccess ? 'payment-success' : 'payment-failed';
  const dedupeKey = `${eventType}:${input.orderId}`;
  const title = isSuccess
    ? 'Pembayaran denda berhasil'
    : 'Pembayaran denda gagal';
  const body = isSuccess
    ? buildPaymentSuccessBody({
        sessionTitle: input.sessionTitle,
        amount: input.amount,
        transactionTime: input.transactionTime ?? null,
      })
    : buildPaymentFailedBody({
        sessionTitle: input.sessionTitle,
        amount: input.amount,
      });
  const url = isSuccess
    ? '/praktikan/riwayat-pembayaran'
    : `/praktikan/tagihan/${input.fineId}`;

  await sendSingleUserNotification({
    db,
    dedupeKey,
    eventType,
    sourceCollection: 'paymentTransactions',
    sourceId: input.orderId,
    userId: input.userId,
    title,
    body,
    data: {
      type: eventType,
      fineId: input.fineId,
      orderId: input.orderId,
      url,
    },
    send,
  });
}

/**
 * Trigger saat dokumen `paymentTransactions/{orderId}` berubah status ke `success` atau `failed`.
 */
export async function handlePaymentTransactionUpdated(
  db: Firestore,
  event: FirestoreUpdateEvent<{ orderId: string }>,
  send: SendPushMessages = sendExpoPushMessages
): Promise<void> {
  const change = event.data;
  if (!change) return;

  const before = change.before.data() ?? {};
  const after = change.after.data() ?? {};
  const orderId = event.params.orderId;

  const beforeStatus = asString(before.status);
  const afterStatus = asString(after.status);

  if (beforeStatus === afterStatus) return;
  if (afterStatus !== 'success' && afterStatus !== 'failed') return;

  const userId = asString(after.userId) || asString(before.userId);
  const fineId = asString(after.fineId) || asString(before.fineId);
  const sessionTitle =
    asString(after.sessionTitle) || asString(before.sessionTitle) || 'Praktikum';
  const amount = asNumber(after.amount) || asNumber(before.amount);
  const transactionTime = toDateOrNull(after.transactionTime);

  await notifyPaymentTransactionStatus(
    db,
    {
      orderId,
      fineId,
      userId,
      sessionTitle,
      amount,
      status: afterStatus,
      transactionTime,
    },
    send
  );
}
