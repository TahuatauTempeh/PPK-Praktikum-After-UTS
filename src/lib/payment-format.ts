/**
 * payment-format.ts: fungsi murni pemformatan nominal Rupiah, timestamp WIB,
 * metode pembayaran, dan metadata status tagihan/pembayaran (Sprint 4 - Dev 4).
 */

import type { FinePaymentStatus, PaymentStatus, TimestampValue } from '@/types';

const BULAN_PENDEK = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

const OFFSET_WIB_MS = 7 * 60 * 60 * 1000;

export interface StatusMeta {
  label: string;
  symbol: string;
  tone: 'unpaid' | 'pending' | 'success' | 'failed';
}

export function formatRupiah(amount: number): string {
  const safe = Math.max(0, Math.round(Number.isFinite(amount) ? amount : 0));
  return `Rp${String(safe).replace(/\B(?=(\d{3})+(?!\d))/g, '.')}`;
}

export function toDateValue(value: TimestampValue | null | undefined): Date | null {
  if (!value) return null;
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value;
  }
  if (typeof value === 'string') {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  if (typeof value === 'object') {
    const candidate = value as { toDate?: () => Date; seconds?: number };
    if (typeof candidate.toDate === 'function') {
      try {
        const d = candidate.toDate();
        return Number.isNaN(d.getTime()) ? null : d;
      } catch {
        return null;
      }
    }
    if (typeof candidate.seconds === 'number') {
      return new Date(candidate.seconds * 1000);
    }
  }
  return null;
}

export function toEpochMs(value: TimestampValue | null | undefined): number {
  return toDateValue(value)?.getTime() ?? 0;
}

/** Memformat timestamp ke "27 Nov 2026, 09.15 WIB". */
export function formatTimestampWIB(value: TimestampValue | null | undefined): string {
  const date = toDateValue(value);
  if (!date) return '—';
  const wib = new Date(date.getTime() + OFFSET_WIB_MS);
  const hari = wib.getUTCDate();
  const bulan = BULAN_PENDEK[wib.getUTCMonth()] ?? '';
  const tahun = wib.getUTCFullYear();
  const jam = String(wib.getUTCHours()).padStart(2, '0');
  const menit = String(wib.getUTCMinutes()).padStart(2, '0');
  return `${hari} ${bulan} ${tahun}, ${jam}.${menit} WIB`;
}

export function getFineStatusMeta(status: FinePaymentStatus): StatusMeta {
  switch (status) {
    case 'unpaid':
      return { label: 'Belum Dibayar', symbol: '!', tone: 'unpaid' };
    case 'pending':
      return { label: 'Pending', symbol: '◷', tone: 'pending' };
    case 'success':
      return { label: 'Berhasil', symbol: '✓', tone: 'success' };
    case 'failed':
      return { label: 'Gagal', symbol: '✕', tone: 'failed' };
  }
}

export function getPaymentStatusMeta(status: PaymentStatus): StatusMeta {
  switch (status) {
    case 'pending':
      return { label: 'Pending', symbol: '◷', tone: 'pending' };
    case 'success':
      return { label: 'Berhasil', symbol: '✓', tone: 'success' };
    case 'failed':
      return { label: 'Gagal', symbol: '✕', tone: 'failed' };
  }
}

export function formatPaymentMethod(paymentType: string | null): string {
  if (!paymentType) return 'Midtrans Sandbox';
  switch (paymentType.toLowerCase()) {
    case 'qris':
      return 'QRIS';
    case 'bank_transfer':
      return 'Virtual Account / Transfer Bank';
    case 'echannel':
      return 'Mandiri Bill';
    case 'gopay':
      return 'GoPay';
    case 'shopeepay':
      return 'ShopeePay';
    case 'cstore':
      return 'Gerai Retail';
    case 'credit_card':
      return 'Kartu Kredit';
    default:
      return paymentType;
  }
}
