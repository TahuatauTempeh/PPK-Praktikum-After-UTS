import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import React from 'react';

import ProfilScreen from './profil-screen';

jest.mock('expo-router', () => ({
  router: { canGoBack: jest.fn(() => true), back: jest.fn(), replace: jest.fn() },
}));
jest.mock('@/context/auth-context', () => ({
  useAuth: () => ({
    profile: { id: 'u1', name: 'Bunga Lestari', nim: '24060123', email: 'bunga@example.com', role: 'praktikan', isAdmin: false },
    signOut: jest.fn(),
  }),
}));
jest.mock('@/context/theme-context', () => ({
  useThemePreference: () => ({ mode: 'system', setMode: jest.fn() }),
}));
jest.mock('@/screens/shared/notification-settings', () => ({ NotificationSettings: () => null }));
jest.mock('@/screens/praktikan/components/layar', () => {
  const { View } = jest.requireActual('react-native');
  return { Layar: ({ children }: { children: unknown }) => <View>{children}</View> };
});

describe('ProfilScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(router.canGoBack).mockReturnValue(true);
  });

  it('tanpa denganKembali (tab asisten/aslab) tidak menampilkan tombol Kembali', async () => {
    await render(<ProfilScreen />);

    expect(screen.getByText('Bunga Lestari')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Kembali' })).toBeNull();
  });

  it('dengan denganKembali menampilkan judul Profil dan kembali ke layar sebelumnya', async () => {
    await render(<ProfilScreen denganKembali />);

    expect(screen.getByRole('header', { name: 'Profil' })).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Kembali' }));

    expect(router.back).toHaveBeenCalled();
    expect(router.replace).not.toHaveBeenCalled();
  });

  it('dibuka langsung lewat URL tanpa riwayat: Kembali mengarah ke Jadwal', async () => {
    jest.mocked(router.canGoBack).mockReturnValue(false);
    await render(<ProfilScreen denganKembali />);

    await fireEvent.press(screen.getByRole('button', { name: 'Kembali' }));

    expect(router.replace).toHaveBeenCalledWith('/(praktikan)');
  });
});
