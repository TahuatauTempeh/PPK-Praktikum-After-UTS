import { render, screen } from '@testing-library/react-native';
import React from 'react';

import MidtransSnapScreen from './snap-screen';

const mockUseFineDetail = jest.fn();

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn() },
  useLocalSearchParams: () => ({
    fineId: 'S1_u-1',
    orderId: 'FINE-ORD-1',
    snapRedirectUrl: 'https://app.sandbox.midtrans.com/snap/v4/redirection/tok-1',
  }),
}));

jest.mock('react-native-webview', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return function MockWebView() {
    return <View testID="midtrans-webview" />;
  };
});

jest.mock('@/hooks/use-payments', () => ({
  useFineDetail: (...args: unknown[]) => mockUseFineDetail(...args),
}));

jest.mock('@/screens/praktikan/components/ikon', () => ({
  Ikon: () => null,
}));

describe('MidtransSnapScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('stays pending and waits for server webhook verification (UAT-PAY-03, FR-PAY-06)', async () => {
    mockUseFineDetail.mockReturnValue({
      fine: { id: 'S1_u-1', status: 'pending' },
      loading: false,
      error: null,
      refresh: jest.fn(),
    });

    await render(<MidtransSnapScreen />);

    expect(screen.getByText('Pending')).toBeTruthy();
    expect(
      screen.getByText(/Menunggu verifikasi pembayaran dari server/i)
    ).toBeTruthy();
    expect(screen.queryByText('Pembayaran terverifikasi berhasil')).toBeNull();
  });

  it('shows verified success banner only after Firestore status becomes success (UAT-PAY-04)', async () => {
    mockUseFineDetail.mockReturnValue({
      fine: { id: 'S1_u-1', status: 'success' },
      loading: false,
      error: null,
      refresh: jest.fn(),
    });

    await render(<MidtransSnapScreen />);

    expect(screen.getByText('Berhasil')).toBeTruthy();
    expect(screen.getByText('Pembayaran terverifikasi berhasil')).toBeTruthy();
  });
});
