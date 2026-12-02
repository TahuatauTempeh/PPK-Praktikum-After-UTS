import type { ServerResponse } from 'node:http';

import { handleCreatePayment } from '../../src/payments/handlers';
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

    const result = await handleCreatePayment(
      {
        db: ctx.db,
        verifyIdToken: async (token) => {
          const decoded = await ctx.auth.verifyIdToken(token);
          return { uid: decoded.uid, email: decoded.email };
        },
        serverKey: ctx.serverKey,
        isProduction: ctx.isProduction,
      },
      { authorizationHeader: authHeader, body }
    );

    writeCorsJson(res, result, ctx.allowedOrigin);
  } catch (error) {
    console.error('[vercel/payments/create] error', error);
    writeCorsJson(res, {
      status: 500,
      body: {
        code: 'INTERNAL_ERROR',
        message: 'Terjadi kesalahan pada layanan pembayaran.',
      },
    });
  }
}
