import type { ServerResponse } from 'node:http';

import {
  handleCorsPreflight,
  writeCorsJson,
  type VercelRequestLike,
} from '../src/payments/vercel-runtime';

export default function handler(req: VercelRequestLike, res: ServerResponse): void {
  if (handleCorsPreflight(req, res)) return;
  writeCorsJson(res, { status: 200, body: { ok: true, service: 'payments-vercel' } });
}
