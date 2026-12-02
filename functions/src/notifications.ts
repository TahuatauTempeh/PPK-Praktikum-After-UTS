/**
 * Cloud Functions Triggers untuk Push Notifications (Sprint 3 - Dev 4).
 * Mendengarkan perubahan sesi (sesi dibuka, jadwal berubah) dan peninjauan izin (disetujui, ditolak).
 * Region: asia-southeast2 (Jakarta), dilengkapi deduplikasi via notificationLogs.
 */

import { getFirestore } from 'firebase-admin/firestore';
import { onDocumentCreated, onDocumentUpdated } from 'firebase-functions/v2/firestore';

import {
  handleFineCreated,
  handlePaymentTransactionUpdated,
  handlePermissionReviewed,
  handleSessionUpdated,
} from './notification-handlers';

export {
  handleFineCreated,
  handlePaymentTransactionUpdated,
  handlePermissionReviewed,
  handleSessionUpdated,
  notifyPaymentTransactionStatus,
} from './notification-handlers';
export type {
  FirestoreCreateEvent,
  FirestoreUpdateEvent,
  PaymentStatusNotificationInput,
  SendPushMessages,
  SnapshotLike,
} from './notification-handlers';

const REGION = 'asia-southeast2';
const MAX_INSTANCES = 10;

/**
 * Trigger saat dokumen sesi diperbarui (sesi dibuka atau jadwal berubah).
 */
export const onSessionUpdated = onDocumentUpdated(
  {
    document: 'sessions/{sessionId}',
    region: REGION,
    maxInstances: MAX_INSTANCES,
    timeoutSeconds: 60,
  },
  async (event) => {
    await handleSessionUpdated(getFirestore(), event);
  }
);

/**
 * Trigger saat peninjauan izin diputuskan (disetujui atau ditolak).
 */
export const onPermissionReviewed = onDocumentUpdated(
  {
    document: 'permissionRequests/{requestId}',
    region: REGION,
    maxInstances: MAX_INSTANCES,
    timeoutSeconds: 60,
  },
  async (event) => {
    await handlePermissionReviewed(getFirestore(), event);
  }
);

/**
 * Trigger saat tagihan denda baru dibuat (`fines/{fineId}`).
 */
export const onFineCreated = onDocumentCreated(
  {
    document: 'fines/{fineId}',
    region: REGION,
    maxInstances: MAX_INSTANCES,
    timeoutSeconds: 60,
  },
  async (event) => {
    await handleFineCreated(getFirestore(), event);
  }
);

/**
 * Trigger saat status transaksi pembayaran diperbarui menjadi `success` atau `failed`.
 */
export const onPaymentTransactionUpdated = onDocumentUpdated(
  {
    document: 'paymentTransactions/{orderId}',
    region: REGION,
    maxInstances: MAX_INSTANCES,
    timeoutSeconds: 60,
  },
  async (event) => {
    await handlePaymentTransactionUpdated(getFirestore(), event);
  }
);
