import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import React from 'react';

import { useAuth } from '@/context/auth-context';

import { BarAtas } from './bar-atas';

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('@/context/auth-context', () => ({ useAuth: jest.fn() }));

function masukSebagai(name: string | undefined) {
  jest.mocked(useAuth).mockReturnValue({ profile: name === undefined ? null : { name } } as ReturnType<typeof useAuth>);
}

describe('BarAtas', () => {
  beforeEach(() => jest.clearAllMocks());

  it('menampilkan logo Chrona, peran, dan huruf depan nama', async () => {
    masukSebagai('muhammad Ibrahim');
    await render(<BarAtas />);

    expect(screen.getByLabelText('Chrona')).toBeTruthy();
    expect(screen.getByText('Praktikan')).toBeTruthy();
    expect(screen.getByText('M')).toBeTruthy();
  });

  it('avatar membuka Profil', async () => {
    masukSebagai('Bunga');
    await render(<BarAtas />);

    await fireEvent.press(screen.getByRole('button', { name: 'Buka profil' }));

    expect(router.push).toHaveBeenCalledWith('/profil');
  });

  it('nama kosong atau profil belum termuat memakai tanda tanya', async () => {
    masukSebagai('   ');
    await render(<BarAtas />);
    expect(screen.getByText('?')).toBeTruthy();

    masukSebagai(undefined);
    await render(<BarAtas />);
    expect(screen.getAllByText('?').length).toBeGreaterThan(0);
  });
});
