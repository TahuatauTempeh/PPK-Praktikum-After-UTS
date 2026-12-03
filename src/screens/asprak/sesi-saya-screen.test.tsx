import { fireEvent, render, screen } from '@testing-library/react-native';
import React from 'react';

import { listenSessionsByAsprak } from '@/lib/session-actions';

import SesiSayaScreen from './sesi-saya-screen';

jest.mock('@/context/auth-context', () => ({ useAuth: () => ({ profile: { id: 'asprak-1', role: 'asprak' } }) }));
jest.mock('@/lib/session-actions', () => ({ listenSessionsByAsprak: jest.fn() }));
jest.mock('@/screens/asisten/components/assistant-screen', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    AssistantScreen: ({ children }: { children: React.ReactNode }) => <View>{children}</View>,
  };
});

function sesi(id: string, status: string, title: string) {
  return { id, status, title, date: '2026-12-01', startTime: '08:00', endTime: '10:00', room: 'A201', classId: 'c1' };
}

it('mengelompokkan sesi Asprak dan membuka detail saat diketuk', async () => {
  jest.mocked(listenSessionsByAsprak).mockImplementation(((_uid: string, cb: (s: unknown[]) => void) => {
    cb([sesi('a', 'open', 'Normalisasi'), sesi('b', 'scheduled', 'Join'), sesi('c', 'closed', 'ERD')]);
    return jest.fn();
  }) as never);
  const onOpen = jest.fn();

  await render(<SesiSayaScreen onOpen={onOpen} onBack={jest.fn()} />);

  expect(listenSessionsByAsprak).toHaveBeenCalledWith('asprak-1', expect.any(Function), expect.any(Function));
  expect(screen.getByText('Sedang Berlangsung (1)')).toBeTruthy();
  expect(screen.getByText('Akan Datang (1)')).toBeTruthy();
  expect(screen.getByText('Selesai (1)')).toBeTruthy();

  await fireEvent.press(screen.getByTestId('sesi-saya-a'));
  expect(onOpen).toHaveBeenCalledWith('a');
});

it('menampilkan keadaan kosong per kelompok', async () => {
  jest.mocked(listenSessionsByAsprak).mockImplementation(((_uid: string, cb: (s: unknown[]) => void) => {
    cb([]);
    return jest.fn();
  }) as never);

  await render(<SesiSayaScreen onOpen={jest.fn()} onBack={jest.fn()} />);

  expect(screen.getByText('Tidak ada sesi yang sedang dibuka.')).toBeTruthy();
  expect(screen.getByText('Belum ada sesi terjadwal.')).toBeTruthy();
});

it('menampilkan galat dengan tombol coba lagi', async () => {
  jest.mocked(listenSessionsByAsprak).mockImplementation(((_uid: string, _cb: unknown, onError: (m: string) => void) => {
    onError('Koneksi bermasalah.');
    return jest.fn();
  }) as never);

  await render(<SesiSayaScreen onOpen={jest.fn()} onBack={jest.fn()} />);

  expect(screen.getByText('Sesi gagal dimuat')).toBeTruthy();
  expect(screen.getByText('Coba lagi')).toBeTruthy();
});
