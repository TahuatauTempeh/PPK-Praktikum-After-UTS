import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { router } from 'expo-router';
import React from 'react';

import { useAuth } from '@/context/auth-context';
import type { UserProfile } from '@/types';

import { HomeScreen } from './home-screen';

jest.mock('expo-router', () => ({ router: { navigate: jest.fn() } }));
jest.mock('@/context/auth-context', () => ({ useAuth: jest.fn() }));
jest.mock('./components/assistant-screen', () => {
  const { View } = jest.requireActual('react-native');
  return { AssistantScreen: ({ children }: { children: unknown }) => <View>{children}</View> };
});
jest.mock('./components/agenda-banner', () => ({ AgendaBanner: () => null }));
// MenuBlock asli memuat ikon SVG; di sini cukup tombol berlabel judul tile.
jest.mock('./components/menu-block', () => {
  const { Pressable, Text } = jest.requireActual('react-native');
  return {
    MenuBlock: ({ title, onPress }: { title: string; onPress: () => void }) => (
      <Pressable accessibilityRole="button" accessibilityLabel={title} onPress={onPress}>
        <Text>{title}</Text>
      </Pressable>
    ),
  };
});

function masukSebagai(profile: Partial<UserProfile>) {
  jest.mocked(useAuth).mockReturnValue({ profile: { name: 'Akka Pratama', ...profile } } as ReturnType<typeof useAuth>);
}

async function tampilkan() {
  await render(<HomeScreen name="Akka Pratama" scheduleDate="2026-12-03" sessions={[]} />);
}

/** Judul tile di bawah satu judul kelompok, sesuai urutan tampil. */
function tileDi(judulKelompok: string): string[] {
  const kelompok = screen.getByRole('header', { name: judulKelompok }).parent!;
  return within(kelompok)
    .getAllByRole('button')
    .map(tombol => tombol.props.accessibilityLabel as string);
}

describe('HomeScreen asisten', () => {
  beforeEach(() => jest.clearAllMocks());

  it('bar atas menampilkan logo, peran, dan avatar yang membuka tab Profil asisten', async () => {
    masukSebagai({ role: 'asprak', isAdmin: false });
    await tampilkan();

    expect(screen.getByLabelText('Chrona')).toBeTruthy();
    expect(screen.getByText('Asprak')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Buka profil' }));
    expect(router.navigate).toHaveBeenCalledWith('/asisten/profil');
  });

  it('Asprak melihat menu dalam tiga kelompok, dengan Sesi Saya dan tanpa Lab', async () => {
    masukSebagai({ role: 'asprak', isAdmin: false });
    await tampilkan();

    expect(tileDi('PRAKTIKUM')).toEqual(['Sesi Saya', 'Jadwal', 'Rekap', 'Peta']);
    expect(tileDi('TINJAU')).toEqual(['Izin', 'Kesan Pesan']);
    expect(tileDi('KELOLA DATA')).toEqual(['Atur Sesi', 'Kelas', 'Peserta']);
  });

  it('Aslab melihat Lab di Kelola Data dan tidak melihat Sesi Saya', async () => {
    masukSebagai({ role: 'aslab', isAdmin: false });
    await tampilkan();

    expect(screen.getByText('Aslab')).toBeTruthy();
    expect(tileDi('PRAKTIKUM')).toEqual(['Jadwal', 'Rekap', 'Peta']);
    expect(tileDi('KELOLA DATA')).toEqual(['Atur Sesi', 'Kelas', 'Peserta', 'Lab']);
  });

  it('tile tetap membuka rute yang sama seperti sebelum dikelompokkan', async () => {
    masukSebagai({ role: 'asprak', isAdmin: false });
    await tampilkan();

    await fireEvent.press(screen.getByRole('button', { name: 'Izin' }));
    expect(router.navigate).toHaveBeenCalledWith('/asisten/izin');
  });
});
