import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import React from 'react';

import { useAuth } from '@/context/auth-context';
import type { UserProfile } from '@/types';

import { BarAtas, labelPeran } from './bar-atas';

jest.mock('expo-router', () => ({ router: { navigate: jest.fn() } }));
jest.mock('@/context/auth-context', () => ({ useAuth: jest.fn() }));

function masukSebagai(profile: Partial<UserProfile> | null) {
  jest.mocked(useAuth).mockReturnValue({ profile } as ReturnType<typeof useAuth>);
}

describe('BarAtas', () => {
  beforeEach(() => jest.clearAllMocks());

  it('menampilkan logo Chrona, peran, dan huruf depan nama', async () => {
    masukSebagai({ name: 'muhammad Ibrahim', role: 'praktikan', isAdmin: false });
    await render(<BarAtas />);

    expect(screen.getByLabelText('Chrona')).toBeTruthy();
    expect(screen.getByText('Praktikan')).toBeTruthy();
    expect(screen.getByText('M')).toBeTruthy();
  });

  it('avatar praktikan membuka layar /profil', async () => {
    masukSebagai({ name: 'Bunga', role: 'praktikan', isAdmin: false });
    await render(<BarAtas />);

    await fireEvent.press(screen.getByRole('button', { name: 'Buka profil' }));

    expect(router.navigate).toHaveBeenCalledWith('/profil');
  });

  it('avatar asisten berpindah ke tab Profil asisten', async () => {
    masukSebagai({ name: 'Akka', role: 'asprak', isAdmin: false });
    await render(<BarAtas profilHref="/asisten/profil" />);

    expect(screen.getByText('Asprak')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Buka profil' }));

    expect(router.navigate).toHaveBeenCalledWith('/asisten/profil');
  });

  it('nama kosong memakai tanda tanya', async () => {
    masukSebagai({ name: '   ', role: 'praktikan', isAdmin: false });
    await render(<BarAtas />);

    expect(screen.getByText('?')).toBeTruthy();
  });

  it('profil belum termuat: tanda tanya dan tanpa chip peran', async () => {
    masukSebagai(null);
    await render(<BarAtas />);

    expect(screen.getByText('?')).toBeTruthy();
    expect(screen.queryByText(/Praktikan|Asprak|Aslab|Admin/)).toBeNull();
  });
});

describe('labelPeran', () => {
  it('admin menang atas peran dasar, sama dengan badge di Profil', () => {
    expect(labelPeran({ role: 'asprak', isAdmin: true })).toBe('Admin');
    expect(labelPeran({ role: 'admin', isAdmin: false })).toBe('Admin');
    expect(labelPeran({ role: 'aslab', isAdmin: false })).toBe('Aslab');
    expect(labelPeran({ role: 'asprak', isAdmin: false })).toBe('Asprak');
    expect(labelPeran({ role: 'praktikan', isAdmin: false })).toBe('Praktikan');
    expect(labelPeran(null)).toBe('');
  });
});
