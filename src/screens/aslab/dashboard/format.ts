import type { LabActivityStatus, PeriodRange } from '@/lib/dashboard-aggregator';
import { toIsoString } from '@/lib/praktikum-helpers';
import { formatSessionDate } from '@/screens/asisten/session-format';
import type { DashboardPeriodFilter, FinePaymentStatus } from '@/types';

export const PERIOD_LABEL: Record<DashboardPeriodFilter, string> = {
  day: 'Hari',
  week: 'Minggu',
  month: 'Bulan',
};

export const LAB_STATUS_LABEL: Record<LabActivityStatus, string> = {
  ongoing: 'Sedang Berlangsung',
  upcoming: 'Akan Datang',
  none: 'Tidak Ada Sesi',
};

export const FINE_STATUS_LABEL: Record<FinePaymentStatus, string> = {
  unpaid: 'Belum Dibayar',
  pending: 'Menunggu',
  success: 'Lunas',
  failed: 'Gagal',
};

const rupiah = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  maximumFractionDigits: 0,
});

/** Rp10.000; spasi non-breaking dari Intl dibuang agar konsisten antar-platform. */
export function formatRupiah(amount: number): string {
  return rupiah.format(amount).replace(/\s/g, '');
}

export function formatPeriodRange(range: PeriodRange, filter: DashboardPeriodFilter): string {
  if (filter === 'month') {
    return new Intl.DateTimeFormat('id-ID', {
      timeZone: 'Asia/Jakarta',
      month: 'long',
      year: 'numeric',
    }).format(new Date(`${range.start}T00:00:00+07:00`));
  }
  if (range.start === range.end) return formatSessionDate(range.start);
  return `${formatSessionDate(range.start)} – ${formatSessionDate(range.end)}`;
}

/** Tanggal dan jam bayar dalam WIB, atau tanda pisah bila belum dibayar. */
export function formatPaidAt(value: unknown): string {
  const iso = toIsoString(value);
  if (!iso) return '–';
  return new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(iso));
}
