import { render, screen } from '@testing-library/react-native';
import React from 'react';

import { TabBarInsetProvider } from '@/context/tab-bar-inset';

import { Hero } from './hero';

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('@/context/auth-context', () => ({ useAuth: () => ({ profile: { name: 'Bunga Lestari' } }) }));

const props = { judul: 'Riwayat kehadiran', watermark: 'riwayat' as const, statistik: [{ nilai: '3', label: 'Hadir' }] };

describe('Hero', () => {
  it('menampilkan judul dan statistik', async () => {
    await render(<Hero {...props} />);

    expect(screen.getByText('Riwayat kehadiran')).toBeTruthy();
    expect(screen.getByText('Hadir')).toBeTruthy();
  });

  it('di layar tab, bar atas dengan avatar Profil tampil di atas kartu', async () => {
    await render(
      <TabBarInsetProvider>
        <Hero {...props} />
      </TabBarInsetProvider>
    );

    expect(screen.getByLabelText('Chrona')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Buka profil' })).toBeTruthy();
  });

  it('di layar tumpuk tanpa bottom bar (mis. Riwayat Pembayaran), bar atas tidak dipasang', async () => {
    await render(<Hero {...props} />);

    expect(screen.queryByLabelText('Chrona')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Buka profil' })).toBeNull();
  });
});
