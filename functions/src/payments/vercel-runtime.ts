/**
 * Runtime helper bersama untuk Vercel Serverless Functions (`functions/api/**`).
 * Menginisialisasi Firebase Admin singleton sekali per warm instance dan
 * menangani CORS serta parsing JSON body secara aman.
 */

import type { IncomingMessage, ServerResponse } from 'node:http';

import { cert, getApps, initializeApp, type App } from 'firebase-admin/app';
import { getAuth, type Auth } from 'firebase-admin/auth';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';

import type { HttpResponsePayload } from './handlers';

export interface VercelRequestLike extends IncomingMessage {
  body?: unknown;
}

export interface VercelPaymentContext {
  app: App;
  db: Firestore;
  auth: Auth;
  serverKey: string;
  webhookSecretKey: string;
  isProduction: boolean;
  allowedOrigin: string;
}

function parseServiceAccount(raw: string): Record<string, unknown> {
  const trimmed = raw.trim();
  const text = trimmed.startsWith('{')
    ? trimmed
    : Buffer.from(trimmed, 'base64').toString('utf8');
  const parsed: unknown = JSON.parse(text);

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('FIREBASE_SERVICE_ACCOUNT_JSON tidak valid.');
  }

  return parsed as Record<string, unknown>;
}

function getOrInitAdminApp(): App {
  const existing = getApps();
  if (existing.length > 0) return existing[0];

  const rawServiceAccount = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (!rawServiceAccount) {
    throw new Error(
      'FIREBASE_SERVICE_ACCOUNT_JSON wajib diisi pada Environment Variables Vercel.'
    );
  }

  return initializeApp({
    credential: cert(parseServiceAccount(rawServiceAccount) as never),
  });
}

export function getVercelPaymentContext(): VercelPaymentContext {
  const app = getOrInitAdminApp();
  const serverKey = process.env.MIDTRANS_SERVER_KEY?.trim() ?? '';
  const webhookSecretKey =
    process.env.MIDTRANS_SIGNATURE_SECRET_KEY?.trim() || serverKey;
  return {
    app,
    db: getFirestore(app),
    auth: getAuth(app),
    serverKey,
    webhookSecretKey,
    isProduction: process.env.MIDTRANS_IS_PRODUCTION === 'true',
    allowedOrigin: process.env.CORS_ALLOWED_ORIGIN?.trim() || '*',
  };
}

export function writeCorsJson(
  res: ServerResponse,
  payload: HttpResponsePayload,
  allowedOrigin: string = process.env.CORS_ALLOWED_ORIGIN?.trim() || '*'
): void {
  res.writeHead(payload.status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': allowedOrigin,
    'Access-Control-Allow-Headers': 'Authorization, Content-Type',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  });
  res.end(JSON.stringify(payload.body));
}

export function handleCorsPreflight(
  req: VercelRequestLike,
  res: ServerResponse,
  allowedOrigin: string = process.env.CORS_ALLOWED_ORIGIN?.trim() || '*'
): boolean {
  if ((req.method ?? 'GET').toUpperCase() !== 'OPTIONS') return false;
  res.writeHead(204, {
    'Access-Control-Allow-Origin': allowedOrigin,
    'Access-Control-Allow-Headers': 'Authorization, Content-Type',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  });
  res.end();
  return true;
}

export async function readVercelJsonBody(req: VercelRequestLike): Promise<unknown> {
  if (req.body !== undefined) {
    if (typeof req.body === 'string') {
      return req.body.trim() ? JSON.parse(req.body) : {};
    }
    if (Buffer.isBuffer(req.body)) {
      const text = req.body.toString('utf8').trim();
      return text ? JSON.parse(text) : {};
    }
    return req.body;
  }

  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let totalBytes = 0;

    req.on('data', (chunk: Buffer) => {
      totalBytes += chunk.length;
      if (totalBytes > 100 * 1024) {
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
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(new Error('INVALID_JSON'));
      }
    });

    req.on('error', reject);
  });
}
