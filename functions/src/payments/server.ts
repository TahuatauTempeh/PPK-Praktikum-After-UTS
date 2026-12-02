/**
 * Entrypoint backend HTTP pembayaran Midtrans Sandbox untuk Heroku / Render (Sprint 4 - Dev 4).
 *
 * Environment wajib:
 *   FIREBASE_SERVICE_ACCOUNT_JSON  Service account Firebase (JSON mentah atau base64)
 *   MIDTRANS_SERVER_KEY            Server Key Midtrans Sandbox (hanya di server!)
 *
 * Environment opsional:
 *   PORT                           Port HTTP (default 8080)
 *   MIDTRANS_IS_PRODUCTION         `false` (default Sandbox)
 *   CORS_ALLOWED_ORIGIN            Origin CORS (default `*`)
 *   ENABLE_NOTIFICATION_WORKER     `true` untuk ikut menjalankan NotificationNotifier di proses sama
 *   FIRESTORE_EMULATOR_HOST        Untuk pengujian lokal dengan emulator
 *   FIREBASE_PROJECT_ID            Project ID saat memakai emulator
 */

import { cert, deleteApp, initializeApp, type App } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';

import {
  handleFineCreated,
  notifyPaymentTransactionStatus,
} from '../notification-handlers';
import { NotificationNotifier } from '../notifier';
import { createPaymentHttpServer } from './http-server';

function readServiceAccount(raw: string): Record<string, unknown> {
  const text = raw.trim().startsWith('{')
    ? raw
    : Buffer.from(raw, 'base64').toString('utf8');
  const parsed: unknown = JSON.parse(text);

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('FIREBASE_SERVICE_ACCOUNT_JSON bukan objek service account yang valid.');
  }

  return parsed as Record<string, unknown>;
}

export async function startPaymentServer(): Promise<void> {
  const serverKey = process.env.MIDTRANS_SERVER_KEY?.trim() ?? '';
  const webhookSecretKey =
    process.env.MIDTRANS_SIGNATURE_SECRET_KEY?.trim() || serverKey;
  if (!serverKey) {
    throw new Error('MIDTRANS_SERVER_KEY wajib diisi di environment server.');
  }

  const emulatorHost = process.env.FIRESTORE_EMULATOR_HOST;
  let app: App;

  if (emulatorHost) {
    app = initializeApp({
      projectId: process.env.FIREBASE_PROJECT_ID ?? 'demo-ppk-payments',
    });
  } else {
    const rawServiceAccount = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
    if (!rawServiceAccount) {
      throw new Error(
        'FIREBASE_SERVICE_ACCOUNT_JSON wajib diisi (JSON mentah atau base64).'
      );
    }

    app = initializeApp({
      credential: cert(readServiceAccount(rawServiceAccount) as never),
    });
  }

  const db = getFirestore(app);
  const auth = getAuth(app);
  const isProduction = process.env.MIDTRANS_IS_PRODUCTION === 'true';
  const port = Number(process.env.PORT ?? 8080);

  const server = createPaymentHttpServer({
    allowedOrigin: process.env.CORS_ALLOWED_ORIGIN ?? '*',
    createPaymentDeps: {
      db,
      verifyIdToken: async (token) => {
        const decoded = await auth.verifyIdToken(token);
        return { uid: decoded.uid, email: decoded.email };
      },
      serverKey,
      isProduction,
    },
    webhookDeps: {
      db,
      serverKey: webhookSecretKey,
      notifyPaymentStatus: async (input) => {
        await notifyPaymentTransactionStatus(db, input);
      },
    },
    notifyFineDeps: {
      db,
      verifyIdToken: async (token) => {
        const decoded = await auth.verifyIdToken(token);
        return { uid: decoded.uid };
      },
      notifyFineCreated: async (fineId, fineData) => {
        await handleFineCreated(db, {
          data: { data: () => fineData },
          params: { fineId },
        });
      },
    },
  });

  let notifier: NotificationNotifier | null = null;
  if (process.env.ENABLE_NOTIFICATION_WORKER === 'true') {
    notifier = new NotificationNotifier({ db });
    await notifier.start();
  }

  await new Promise<void>((resolve) => {
    server.listen(port, () => {
      console.log(`[payments] server aktif pada port ${port} (sandbox=${!isProduction})`);
      resolve();
    });
  });

  let shuttingDown = false;
  const shutdown = async (signal: string): Promise<void> => {
    if (shuttingDown) return;
    shuttingDown = true;

    console.log(`[payments] menerima ${signal}; menutup server`);
    await new Promise<void>((resolve) => server.close(() => resolve()));
    if (notifier) {
      await notifier.stop();
    }
    await deleteApp(app);
    process.exit(0);
  };

  process.once('SIGTERM', () => void shutdown('SIGTERM'));
  process.once('SIGINT', () => void shutdown('SIGINT'));
}

if (require.main === module) {
  startPaymentServer().catch((error) => {
    console.error('[payments] gagal start', error);
    process.exit(1);
  });
}
