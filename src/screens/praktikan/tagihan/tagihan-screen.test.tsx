import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import React from 'react';

import type { Fine } from '@/types';

import TagihanScreen from './tagihan-screen';

const mockUseMyFines = jest.fn();

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), navigate: jest.fn(), back: jest.fn() },
  useIsFocused: () => true,
}));

jest.mock('@/hooks/use-payments', () => ({
  useMyFines: (...args: unknown[]) => mockUseMyFines(...args),
}));

jest.mock('@/screens/praktikan/guard', () => ({
  useUserPraktikan: () => ({ id: 'u-praktikan-1', name: 'Budi', role: 'praktikan' }),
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

describe('TagihanScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders fine cards with nominal and Indonesian status text and opens detail (UAT-PAY-01)', async () => {
    const sampleFine: Fine = {
      id: 'S1_u-praktikan-1',
      userId: 'u-praktikan-1',
      userName: 'Budi',
      userNim: '230001',
      sessionId: 'S1',
      sessionTitle: 'Basis Data — Pertemuan 1',
      sessionDate: '2026-11-27',
      classId: 'C1',
      laboratoryId: 'L1',
      attendanceId: 'S1_u-praktikan-1',
      reason: 'late',
      lateMinutes: 12,
      amount: 10000,
      status: 'unpaid',
      latestOrderId: null,
      paidAt: null,
      createdAt: '2026-11-27T01:12:00.000Z',
      updatedAt: '2026-11-27T01:12:00.000Z',
    };

    mockUseMyFines.mockReturnValue({
      fines: [sampleFine],
      loading: false,
      error: null,
      refresh: jest.fn(),
    });

    await render(<TagihanScreen />);

    expect(screen.getByText('Basis Data — Pertemuan 1')).toBeTruthy();
    expect(screen.getByText('Rp10.000')).toBeTruthy();
    expect(screen.getByText('Belum Dibayar')).toBeTruthy();

    await fireEvent.press(screen.getByText('Basis Data — Pertemuan 1'));
    expect(router.push).toHaveBeenCalledWith('/praktikan/tagihan/S1_u-praktikan-1');

    await fireEvent.press(screen.getByText('Lihat Riwayat Pembayaran'));
    expect(router.push).toHaveBeenCalledWith('/praktikan/riwayat-pembayaran');
  });

  it('shows empty state when praktikan has no fines', async () => {
    mockUseMyFines.mockReturnValue({
      fines: [],
      loading: false,
      error: null,
      refresh: jest.fn(),
    });

    await render(<TagihanScreen />);
    expect(screen.getByText('Tidak ada tagihan denda')).toBeTruthy();
  });
});
