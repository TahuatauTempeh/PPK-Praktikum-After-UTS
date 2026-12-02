import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import React from 'react';

import LabHubScreen from './lab-hub-screen';

let mockIsAdmin = false;

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: jest.fn(() => false) },
}));
jest.mock('@/context/auth-context', () => ({
  useAuth: () => ({ profile: { id: 'u1', name: 'Rina', role: 'aslab', isAdmin: mockIsAdmin } }),
}));
jest.mock('@/screens/asisten/components/schedule-icon', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return { ScheduleIcon: () => <View /> };
});
jest.mock('@/screens/asisten/components/assistant-screen', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    AssistantScreen: ({ header, children }: { header?: React.ReactNode; children: React.ReactNode }) => (
      <View>
        {header}
        {children}
      </View>
    ),
  };
});

describe('LabHubScreen (UAT-ASLAB-08)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockIsAdmin = false;
  });

  it('menampilkan tiga menu bulk insert terpisah dan navigasi ke rutenya masing-masing', async () => {
    await render(<LabHubScreen />);

    expect(screen.getByText('Daftar Lab')).toBeTruthy();
    expect(screen.getByText('Tambah Lab')).toBeTruthy();
    expect(screen.getByText('Bulk Insert Lab')).toBeTruthy();
    expect(screen.getByText('Bulk Insert Praktikan')).toBeTruthy();
    expect(screen.getByText('Bulk Insert Asprak')).toBeTruthy();
    expect(screen.getByText('Pindah Lab')).toBeTruthy();
    expect(screen.queryByLabelText('Kembali')).toBeNull();

    await fireEvent.press(screen.getByText('Bulk Insert Lab'));
    await fireEvent.press(screen.getByText('Bulk Insert Praktikan'));
    await fireEvent.press(screen.getByText('Bulk Insert Asprak'));

    expect(router.push).toHaveBeenNthCalledWith(1, '/aslab/bulk/lab');
    expect(router.push).toHaveBeenNthCalledWith(2, '/aslab/bulk/praktikan');
    expect(router.push).toHaveBeenNthCalledWith(3, '/aslab/bulk/asprak');
  });

  it('menampilkan tombol kembali ke area asisten saat dibuka oleh admin', async () => {
    mockIsAdmin = true;
    await render(<LabHubScreen />);

    await fireEvent.press(screen.getByLabelText('Kembali'));
    expect(router.replace).toHaveBeenCalledWith('/asisten');
  });
});
