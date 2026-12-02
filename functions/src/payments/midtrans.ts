/**
 * Utilitas integrasi Midtrans Snap Sandbox & verifikasi signature webhook (Sprint 4 - Dev 4).
 * Seluruh pemakaian MIDTRANS_SERVER_KEY hanya berjalan di sisi backend.
 */

import { createHash, timingSafeEqual } from 'node:crypto';

export const MIDTRANS_SANDBOX_SNAP_URL =
  'https://app.sandbox.midtrans.com/snap/v1/transactions';
export const MIDTRANS_PRODUCTION_SNAP_URL =
  'https://app.midtrans.com/snap/v1/transactions';

export type PaymentStatus = 'pending' | 'success' | 'failed';

export interface MidtransWebhookPayload {
  order_id?: unknown;
  status_code?: unknown;
  gross_amount?: unknown;
  signature_key?: unknown;
  transaction_status?: unknown;
  fraud_status?: unknown;
  payment_type?: unknown;
  transaction_id?: unknown;
  transaction_time?: unknown;
}

export interface CreateSnapTransactionInput {
  orderId: string;
  amount: number;
  sessionTitle: string;
  customerName?: string;
  customerEmail?: string;
  serverKey: string;
  isProduction?: boolean;
}

export interface CreateSnapTransactionResult {
  snapToken: string;
  snapRedirectUrl: string;
}

export type FetchLike = (
  url: string,
  init?: {
    method?: string;
    headers?: Record<string, string>;
    body?: string;
  }
) => Promise<{
  ok: boolean;
  status: number;
  json(): Promise<unknown>;
}>;

/**
 * Menghitung SHA-512 signature resmi Midtrans:
 * SHA512(order_id + status_code + gross_amount + serverKey).
 * Wajib memakai string mentah `gross_amount` dari payload webhook (mis. "10000.00").
 */
export function computeMidtransSignature(
  orderId: string,
  statusCode: string,
  grossAmount: string,
  serverKey: string
): string {
  return createHash('sha512')
    .update(`${orderId}${statusCode}${grossAmount}${serverKey}`)
    .digest('hex');
}

/**
 * Memverifikasi `signature_key` payload webhook secara constant-time.
 */
export function verifyMidtransSignature(
  payload: MidtransWebhookPayload,
  serverKey: string
): boolean {
  if (!serverKey) return false;

  const orderId = typeof payload.order_id === 'string' ? payload.order_id : '';
  const statusCode =
    typeof payload.status_code === 'string' ? payload.status_code : '';
  const grossAmount =
    typeof payload.gross_amount === 'string' ? payload.gross_amount : '';
  const signatureKey =
    typeof payload.signature_key === 'string'
      ? payload.signature_key.trim().toLowerCase()
      : '';

  if (!orderId || !statusCode || !grossAmount || !signatureKey) {
    return false;
  }

  const expected = computeMidtransSignature(
    orderId,
    statusCode,
    grossAmount,
    serverKey
  ).toLowerCase();

  const expectedBuf = Buffer.from(expected, 'utf8');
  const receivedBuf = Buffer.from(signatureKey, 'utf8');

  if (expectedBuf.length !== receivedBuf.length) {
    return false;
  }

  return timingSafeEqual(expectedBuf, receivedBuf);
}

/**
 * Memetakan status transaksi Midtrans ke status pembayaran aplikasi:
 * - settlement / capture (fraud_status accept) -> success
 * - pending / capture (fraud_status challenge) -> pending
 * - deny / cancel / expire / failure / capture (fraud_status deny) -> failed
 */
export function mapMidtransStatus(
  transactionStatus: unknown,
  fraudStatus?: unknown
): PaymentStatus | null {
  const txStatus =
    typeof transactionStatus === 'string'
      ? transactionStatus.trim().toLowerCase()
      : '';
  const fraud =
    typeof fraudStatus === 'string' ? fraudStatus.trim().toLowerCase() : '';

  if (txStatus === 'settlement') {
    return 'success';
  }

  if (txStatus === 'capture') {
    if (fraud === 'deny') return 'failed';
    if (fraud === 'challenge') return 'pending';
    return 'success';
  }

  if (txStatus === 'pending') {
    return 'pending';
  }

  if (
    txStatus === 'deny' ||
    txStatus === 'cancel' ||
    txStatus === 'expire' ||
    txStatus === 'failure'
  ) {
    return 'failed';
  }

  return null;
}

/**
 * Membuat order_id unik sesuai batas Midtrans (maks 50 karakter alfanumerik/`-`).
 */
export function buildPaymentOrderId(
  fineId: string,
  nowMs: number = Date.now()
): string {
  const hash = createHash('sha256')
    .update(fineId)
    .digest('hex')
    .slice(0, 12)
    .toUpperCase();
  return `FINE-${hash}-${nowMs}`;
}

/**
 * Mengurai `transaction_time` Midtrans ("YYYY-MM-DD HH:mm:ss" dalam WIB) ke Date.
 */
export function parseMidtransTransactionTime(value: unknown): Date | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;

  const isoCandidate = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(trimmed)
    ? `${trimmed.replace(' ', 'T')}+07:00`
    : trimmed;
  const parsed = new Date(isoCandidate);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

/**
 * Memanggil Midtrans Snap API untuk mendapatkan token dan redirect URL pembayaran.
 */
export async function createMidtransSnapTransaction(
  input: CreateSnapTransactionInput,
  fetchFn: FetchLike = fetch
): Promise<CreateSnapTransactionResult> {
  if (!input.serverKey) {
    throw new Error('MIDTRANS_SERVER_KEY belum dikonfigurasi di server.');
  }

  const endpoint = input.isProduction
    ? MIDTRANS_PRODUCTION_SNAP_URL
    : MIDTRANS_SANDBOX_SNAP_URL;
  const basicAuth = Buffer.from(`${input.serverKey}:`).toString('base64');
  const itemName = `Denda ${input.sessionTitle || 'Praktikum'}`.slice(0, 50);

  const payload: Record<string, unknown> = {
    transaction_details: {
      order_id: input.orderId,
      gross_amount: Math.round(input.amount),
    },
    item_details: [
      {
        id: input.orderId.slice(0, 50),
        price: Math.round(input.amount),
        quantity: 1,
        name: itemName,
      },
    ],
  };

  if (input.customerName || input.customerEmail) {
    payload.customer_details = {
      first_name: input.customerName || 'Praktikan',
      ...(input.customerEmail ? { email: input.customerEmail } : {}),
    };
  }

  const response = await fetchFn(endpoint, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      Authorization: `Basic ${basicAuth}`,
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    throw new Error(`Midtrans Snap mengembalikan HTTP ${response.status}.`);
  }

  const data = (await response.json()) as {
    token?: unknown;
    redirect_url?: unknown;
  };

  if (
    typeof data.token !== 'string' ||
    !data.token ||
    typeof data.redirect_url !== 'string' ||
    !data.redirect_url
  ) {
    throw new Error('Respons Midtrans Snap tidak menyertakan token atau redirect_url.');
  }

  return {
    snapToken: data.token,
    snapRedirectUrl: data.redirect_url,
  };
}
