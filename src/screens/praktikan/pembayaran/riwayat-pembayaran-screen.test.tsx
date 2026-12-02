import { render, screen } from '@testing-library/react-native';
import React from 'react';

import type { PaymentTransaction } from '@/types';

import RiwayatPembayaranScreen from './riwayat-pembayaran-screen';

const mockUseMyPaymentTransactions = jest.fn();

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), navigate: jest.fn(), back: jest.fn() },
  useIsFocused: () => true,
}));

jest.mock('@/hooks/use-payments', () => ({
  useMyPaymentTransactions: (...args: unknown[]) =>
    mockUseMyPaymentTransactions(...args),
}));

jest.mock('@/screens/praktikan/guard', () => ({
  useUserPraktikan: () => ({ id: 'u-praktikan-2', name: 'Siti', role: 'praktikan' }),
}));

jest.mock('@/screens/praktikan/components/layar', () => ({
  Layar: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

jest.mock('@/screens/praktikan/components/hero', () => {
  const { Text } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    Hero: ({ judul }: { judul: string }) => <Text>{judul}</Text>,
  };
});

jest.mock('@/screens/praktikan/components/latar', () => ({
  KilauKaca: () => null,
}));

jest.mock('@/screens/praktikan/components/ikon', () => ({
  Ikon: () => null,
}));

describe('RiwayatPembayaranScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('displays all 5 required payment history fields from Firestore (UAT-PAY-09, UAT-PNOT-05)', async () => {
    const transactions: PaymentTransaction[] = [
      {
        orderId: 'FINE-ABC-1',
        fineId: 'S1_u-praktikan-2',
        userId: 'u-praktikan-2',
        sessionId: 'S1',
        sessionTitle: 'Basis Data — Pertemuan 1',
        fineCreatedAt: '2026-11-27T01:15:00.000Z',
        amount: 10000,
        status: 'success',
        paymentType: 'qris',
        midtransTransactionId: 'mt-1',
        midtransTransactionStatus: 'settlement',
        snapToken: 'tok-1',
        snapRedirectUrl: 'https://app.sandbox.midtrans.com/snap/v4/redirection/tok-1',
        transactionTime: '2026-11-27T02:15:00.000Z',
        webhookVerifiedAt: '2026-11-27T02:15:02.000Z',
        createdAt: '2026-11-27T02:14:00.000Z',
        updatedAt: '2026-11-27T02:15:02.000Z',
      },
      {
        orderId: 'FINE-ABC-2',
        fineId: 'S2_u-praktikan-2',
        userId: 'u-praktikan-2',
        sessionId: 'S2',
        sessionTitle: 'Jaringan Komputer — Pertemuan 2',
        fineCreatedAt: '2026-11-28T01:15:00.000Z',
        amount: 15000,
        status: 'failed',
        paymentType: 'bank_transfer',
        midtransTransactionId: 'mt-2',
        midtransTransactionStatus: 'expire',
        snapToken: 'tok-2',
        snapRedirectUrl: 'https://app.sandbox.midtrans.com/snap/v4/redirection/tok-2',
        transactionTime: '2026-11-28T03:00:00.000Z',
        webhookVerifiedAt: '2026-11-28T03:00:05.000Z',
        createdAt: '2026-11-28T02:00:00.000Z',
        updatedAt: '2026-11-28T03:00:05.000Z',
      },
    ];

    mockUseMyPaymentTransactions.mockReturnValue({
      transactions,
      loading: false,
      error: null,
      refresh: jest.fn(),
    });

    await render(<RiwayatPembayaranScreen />);

    // 1. Informasi sesi
    expect(screen.getByText('Basis Data — Pertemuan 1')).toBeTruthy();
    expect(screen.getByText('Jaringan Komputer — Pertemuan 2')).toBeTruthy();
    // 2. Tanggal tagihan (WIB)
    expect(screen.getByText('27 Nov 2026, 08.15 WIB')).toBeTruthy();
    // 3. Nominal denda
    expect(screen.getByText('Rp10.000')).toBeTruthy();
    expect(screen.getByText('Rp15.000')).toBeTruthy();
    // 4. Waktu transaksi (WIB)
    expect(screen.getByText('27 Nov 2026, 09.15 WIB')).toBeTruthy();
    // 5. Status pembayaran
    expect(screen.getByText('Berhasil')).toBeTruthy();
    expect(screen.getByText('Gagal')).toBeTruthy();
  });
});
