/**
 * HTTP Server ringan (node:http) untuk backend pembayaran Midtrans Sandbox (Sprint 4 - Dev 4).
 * Menyediakan:
 *  - GET  /health
 *  - POST /api/payments/create
 *  - POST /api/payments/midtrans-webhook
 */

import {
  createServer,
  type IncomingMessage,
  type Server,
  type ServerResponse,
} from 'node:http';

import {
  handleCreatePayment,
  handleMidtransWebhook,
  handleNotifyFineCreated,
  type CreatePaymentDeps,
  type HttpResponsePayload,
  type NotifyFineDeps,
  type WebhookDeps,
} from './handlers';

const MAX_BODY_BYTES = 100 * 1024;

export interface PaymentServerDeps {
  createPaymentDeps: CreatePaymentDeps;
  webhookDeps: WebhookDeps;
  notifyFineDeps?: NotifyFineDeps;
  allowedOrigin?: string;
}

function sendJson(
  res: ServerResponse,
  payload: HttpResponsePayload,
  allowedOrigin: string
): void {
  res.writeHead(payload.status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': allowedOrigin,
    'Access-Control-Allow-Headers': 'Authorization, Content-Type',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  });
  res.end(JSON.stringify(payload.body));
}

async function readJsonBody(req: IncomingMessage): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let totalBytes = 0;

    req.on('data', (chunk: Buffer) => {
      totalBytes += chunk.length;
      if (totalBytes > MAX_BODY_BYTES) {
        reject(new Error('BODY_TOO_LARGE'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => {
      if (chunks.length === 0) {
        resolve({});
        return;
      }
      const raw = Buffer.concat(chunks).toString('utf8');
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error('INVALID_JSON'));
      }
    });

    req.on('error', reject);
  });
}

export function createPaymentHttpServer(deps: PaymentServerDeps): Server {
  const allowedOrigin = deps.allowedOrigin ?? '*';

  return createServer((req, res) => {
    void (async () => {
      const method = (req.method ?? 'GET').toUpperCase();
      const pathname = new URL(req.url ?? '/', 'http://localhost').pathname;

      if (method === 'OPTIONS') {
        res.writeHead(204, {
          'Access-Control-Allow-Origin': allowedOrigin,
          'Access-Control-Allow-Headers': 'Authorization, Content-Type',
          'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        });
        res.end();
        return;
      }

      if (method === 'GET' && pathname === '/health') {
        sendJson(res, { status: 200, body: { ok: true } }, allowedOrigin);
        return;
      }

      if (method === 'POST' && pathname === '/api/payments/create') {
        let body: unknown;
        try {
          body = await readJsonBody(req);
        } catch (error) {
          const message =
            error instanceof Error && error.message === 'BODY_TOO_LARGE'
              ? 'Ukuran payload terlalu besar.'
              : 'Format JSON tidak valid.';
          sendJson(
            res,
            { status: 400, body: { code: 'INVALID_REQUEST', message } },
            allowedOrigin
          );
          return;
        }

        const authHeader =
          typeof req.headers.authorization === 'string'
            ? req.headers.authorization
            : undefined;
        const result = await handleCreatePayment(deps.createPaymentDeps, {
          authorizationHeader: authHeader,
          body,
        });
        sendJson(res, result, allowedOrigin);
        return;
      }

      if (method === 'POST' && pathname === '/api/payments/midtrans-webhook') {
        let body: unknown;
        try {
          body = await readJsonBody(req);
        } catch {
          sendJson(
            res,
            {
              status: 400,
              body: {
                code: 'INVALID_REQUEST',
                message: 'Format JSON webhook tidak valid.',
              },
            },
            allowedOrigin
          );
          return;
        }

        const result = await handleMidtransWebhook(deps.webhookDeps, body);
        sendJson(res, result, allowedOrigin);
        return;
      }

      if (method === 'POST' && pathname === '/api/payments/notify-fine' && deps.notifyFineDeps) {
        let body: unknown;
        try {
          body = await readJsonBody(req);
        } catch {
          sendJson(
            res,
            {
              status: 400,
              body: {
                code: 'INVALID_REQUEST',
                message: 'Format JSON tidak valid.',
              },
            },
            allowedOrigin
          );
          return;
        }

        const authHeader =
          typeof req.headers.authorization === 'string'
            ? req.headers.authorization
            : undefined;
        const result = await handleNotifyFineCreated(deps.notifyFineDeps, {
          authorizationHeader: authHeader,
          body,
        });
        sendJson(res, result, allowedOrigin);
        return;
      }

      sendJson(
        res,
        { status: 404, body: { code: 'NOT_FOUND', message: 'Endpoint tidak ditemukan.' } },
        allowedOrigin
      );
    })().catch(() => {
      sendJson(
        res,
        {
          status: 500,
          body: { code: 'INTERNAL_ERROR', message: 'Terjadi kesalahan internal server.' },
        },
        allowedOrigin
      );
    });
  });
}
