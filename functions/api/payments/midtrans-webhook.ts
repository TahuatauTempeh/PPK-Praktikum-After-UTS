import type { ServerResponse } from 'node:http';

import { notifyPaymentTransactionStatus } from '../../src/notification-handlers';
import { handleMidtransWebhook } from '../../src/payments/handlers';
import {
  getVercelPaymentContext,
  handleCorsPreflight,
  readVercelJsonBody,
  writeCorsJson,
  type VercelRequestLike,
} from '../../src/payments/vercel-runtime';

export default async function handler(
  req: VercelRequestLike,
  res: ServerResponse
): Promise<void> {
  if (handleCorsPreflight(req, res)) return;

  if ((req.method ?? 'GET').toUpperCase() !== 'POST') {
    writeCorsJson(res, {
      status: 405,
      body: { code: 'METHOD_NOT_ALLOWED', message: 'Gunakan metode POST.' },
    });
    return;
  }

  try {
    const ctx = getVercelPaymentContext();
    const body = await readVercelJsonBody(req);

    const result = await handleMidtransWebhook(
      {
        db: ctx.db,
        serverKey: ctx.webhookSecretKey,
        notifyPaymentStatus: async (input) => {
          await notifyPaymentTransactionStatus(ctx.db, input);
        },
      },
      body
    );

    writeCorsJson(res, result, ctx.allowedOrigin);
  } catch (error) {
    console.error('[vercel/payments/midtrans-webhook] error', error);
    writeCorsJson(res, {
      status: 500,
      body: {
        code: 'INTERNAL_ERROR',
        message: 'Terjadi kesalahan saat memproses webhook Midtrans.',
      },
    });
  }
}
