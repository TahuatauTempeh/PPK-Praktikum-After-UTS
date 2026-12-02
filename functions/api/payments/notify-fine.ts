import type { ServerResponse } from 'node:http';

import { handleFineCreated } from '../../src/notification-handlers';
import { handleNotifyFineCreated } from '../../src/payments/handlers';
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
    const authHeader =
      typeof req.headers.authorization === 'string'
        ? req.headers.authorization
        : undefined;

    const result = await handleNotifyFineCreated(
      {
        db: ctx.db,
        verifyIdToken: async (token) => {
          const decoded = await ctx.auth.verifyIdToken(token);
          return { uid: decoded.uid };
        },
        notifyFineCreated: async (fineId, fineData) => {
          await handleFineCreated(ctx.db, {
            data: { data: () => fineData },
            params: { fineId },
          });
        },
      },
      { authorizationHeader: authHeader, body }
    );

    writeCorsJson(res, result, ctx.allowedOrigin);
  } catch (error) {
    console.error('[vercel/payments/notify-fine] error', error);
    writeCorsJson(res, {
      status: 500,
      body: {
        code: 'INTERNAL_ERROR',
        message: 'Terjadi kesalahan saat mengirim notifikasi denda.',
      },
    });
  }
}
