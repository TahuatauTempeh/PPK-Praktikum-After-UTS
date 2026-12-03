import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import React from 'react';

import type { Fine } from '@/types';

import TagihanDetailScreen from './tagihan-detail-screen';

const mockUseFineDetail = jest.fn();
const mockCreateFinePayment = jest.fn();

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn() },
  useLocalSearchParams: () => ({ id: 'S1_u-1' }),
  useIsFocused: () => true,
}));

jest.mock('@/hooks/use-payments', () => ({
  useFineDetail: (...args: unknown[]) => mockUseFineDetail(...args),
}));

jest.mock('@/lib/payment-service', () => ({
  createFinePayment: (...args: unknown[]) => mockCreateFinePayment(...args),
}));

jest.mock('@/screens/praktikan/guard', () => ({
  useUserPraktikan: () => ({ id: 'u-1', name: 'Budi', role: 'praktikan' }),
}));

jest.mock('@/screens/praktikan/components/layar', () => ({
  Layar: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

jest.mock('@/screens/praktikan/components/latar', () => ({
  KilauKaca: () => null,
}));

jest.mock('@/screens/praktikan/components/ikon', () => ({
  Ikon: () => null,
}));

const BASE_FINE: Fine = {
  id: 'S1_u-1',
  userId: 'u-1',
  userName: 'Budi',
  userNim: '230001',
  sessionId: 'S1',
  sessionTitle: 'Basis Data',
  sessionDate: '2026-11-27',
  classId: 'C1',
  laboratoryId: 'L1',
  attendanceId: 'S1_u-1',
  reason: 'late',
  lateMinutes: 11,
  amount: 10000,
  status: 'unpaid',
  latestOrderId: null,
  paidAt: null,
  createdAt: '2026-11-27T01:11:00.000Z',
  updatedAt: '2026-11-27T01:11:00.000Z',
};

describe('TagihanDetailScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('initiates backend payment and opens Midtrans Snap route (UAT-PAY-02)', async () => {
    mockUseFineDetail.mockReturnValue({
      fine: BASE_FINE,
      loading: false,
      error: null,
      refresh: jest.fn(),
    });
    mockCreateFinePayment.mockResolvedValue({
      ok: true,
      orderId: 'FINE-TEST-1',
      snapToken: 'tok-1',
      snapRedirectUrl: 'https://app.sandbox.midtrans.com/snap/v4/redirection/tok-1',
    });

    await render(<TagihanDetailScreen />);

    expect(screen.getByText('Rp10.000')).toBeTruthy();
    expect(
      screen.getByText(/tidak mengubah status kehadiran praktikum/i)
    ).toBeTruthy();

    await fireEvent.press(screen.getByText('Bayar Sekarang'));

    await waitFor(() => {
      expect(mockCreateFinePayment).toHaveBeenCalledWith('S1_u-1');
      expect(router.push).toHaveBeenCalledWith({
        pathname: '/praktikan/pembayaran/snap',
        params: {
          fineId: 'S1_u-1',
          orderId: 'FINE-TEST-1',
          snapRedirectUrl:
            'https://app.sandbox.midtrans.com/snap/v4/redirection/tok-1',
        },
      });
    });
  });

  it('hides pay button when fine is already verified success', async () => {
    mockUseFineDetail.mockReturnValue({
      fine: { ...BASE_FINE, status: 'success', paidAt: '2026-11-27T02:00:00.000Z' },
      loading: false,
      error: null,
      refresh: jest.fn(),
    });

    await render(<TagihanDetailScreen />);

    expect(screen.getByText('Berhasil')).toBeTruthy();
    expect(screen.queryByText('Bayar Sekarang')).toBeNull();
    expect(screen.getByText('Lihat Riwayat Pembayaran')).toBeTruthy();
  });
});
