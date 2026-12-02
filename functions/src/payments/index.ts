/**
 * Cloud Functions v2 HTTP endpoints untuk pembayaran Midtrans Sandbox (Sprint 4 - Dev 4).
 * Dipakai bila Firebase project di-upgrade ke Blaze; untuk Spark gunakan `server.ts`.
 */

import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { onRequest } from 'firebase-functions/v2/https';

import { notifyPaymentTransactionStatus } from '../notification-handlers';
import { handleCreatePayment, handleMidtransWebhook } from './handlers';

export {
  handleCreatePayment,
  handleMidtransWebhook,
  handleNotifyFineCreated,
} from './handlers';
export { createPaymentHttpServer } from './http-server';
export {
  buildPaymentOrderId,
  computeMidtransSignature,
  createMidtransSnapTransaction,
  mapMidtransStatus,
  parseMidtransTransactionTime,
  verifyMidtransSignature,
} from './midtrans';

const REGION = 'asia-southeast2';

export const createPayment = onRequest(
  { region: REGION, cors: true, maxInstances: 10, timeoutSeconds: 60 },
  async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).json({ code: 'METHOD_NOT_ALLOWED', message: 'Gunakan metode POST.' });
      return;
    }

    const serverKey = process.env.MIDTRANS_SERVER_KEY?.trim() ?? '';
    const result = await handleCreatePayment(
      {
        db: getFirestore(),
        verifyIdToken: async (token) => {
          const decoded = await getAuth().verifyIdToken(token);
          return { uid: decoded.uid, email: decoded.email };
        },
        serverKey,
        isProduction: process.env.MIDTRANS_IS_PRODUCTION === 'true',
      },
      {
        authorizationHeader:
          typeof req.headers.authorization === 'string'
            ? req.headers.authorization
            : undefined,
        body: req.body,
      }
    );

    res.status(result.status).json(result.body);
  }
);

export const midtransWebhook = onRequest(
  { region: REGION, maxInstances: 10, timeoutSeconds: 60 },
  async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).json({ code: 'METHOD_NOT_ALLOWED', message: 'Gunakan metode POST.' });
      return;
    }

    const db = getFirestore();
    const webhookSecretKey =
      process.env.MIDTRANS_SIGNATURE_SECRET_KEY?.trim() ||
      process.env.MIDTRANS_SERVER_KEY?.trim() ||
      '';
    const result = await handleMidtransWebhook(
      {
        db,
        serverKey: webhookSecretKey,
        notifyPaymentStatus: async (input) => {
          await notifyPaymentTransactionStatus(db, input);
        },
      },
      req.body
    );

    res.status(result.status).json(result.body);
  }
);
