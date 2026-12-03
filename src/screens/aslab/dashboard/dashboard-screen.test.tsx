import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import React from 'react';

import { getWibDateAndTime } from '@/lib/laboratory-activity';

import AslabDashboardScreen from './dashboard-screen';

// Tanggal dihitung saat listener dipanggil: factory jest.mock jalan sebelum konstanta modul siap.
function mockDates() {
  const today = getWibDateAndTime(new Date()).today;
  const tomorrow = new Date(Date.parse(`${today}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
  return { today, tomorrow };
}

let mockFinesError: string | null = null;
let mockAttendanceErrors = 0;
let mockFromCache = false;

function mockEmit<T>(items: () => T[]) {
  return (onData: (items: T[]) => void) => {
    onData(items());
    return () => {};
  };
}

jest.mock('expo-router', () => ({ router: { push: jest.fn(), navigate: jest.fn() } }));
jest.mock('@/context/auth-context', () => ({
  useAuth: () => ({ profile: { id: 'aslab-1', name: 'Rina', role: 'aslab', isAdmin: false } }),
}));
// Kerangka layar membutuhkan NavigationContainer; yang diuji hanya isi dashboard.
jest.mock('@/screens/asisten/components/assistant-screen', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return { AssistantScreen: ({ children }: { children: React.ReactNode }) => <View>{children}</View> };
});
jest.mock('@/lib/laboratory-service', () => ({
  listenLaboratories: mockEmit(() => [
    { id: 'lab-a', name: 'Lab A201', building: 'Gedung A', floor: '2', room: 'A201', isActive: true, aslabIds: ['aslab-1'] },
    { id: 'lab-z', name: 'Lab Lain', building: '', floor: '', room: '', isActive: true, aslabIds: ['aslab-9'] },
  ]),
}));
jest.mock('@/lib/course-service', () => ({ listenCourses: mockEmit(() => []) }));
jest.mock('@/lib/session-actions', () => ({
  listenAllSessions: mockEmit(() => [
    { id: 's1', classId: 'k', title: 'Basis Data P1', date: mockDates().today, startTime: '00:00', endTime: '23:59', room: 'A201', status: 'open', laboratoryId: 'lab-a' },
    { id: 's2', classId: 'k', title: 'Basis Data P2', date: mockDates().tomorrow, startTime: '08:00', endTime: '10:00', room: 'A201', status: 'scheduled', laboratoryId: 'lab-a' },
  ]),
}));
jest.mock('@/lib/attendance-service', () => ({
  listenAllAttendance: (onData: (items: unknown[]) => void, onError: (message: string) => void) => {
    if (mockAttendanceErrors > 0) {
      mockAttendanceErrors -= 1;
      onError('Koneksi terputus.');
    } else onData([]);
    return () => {};
  },
}));
jest.mock('@/lib/dashboard-service', () => ({
  listenSyncState: (onChange: (fromCache: boolean) => void) => {
    onChange(mockFromCache);
    return () => {};
  },
  listenLabMemberships: mockEmit(() => [
    { laboratoryId: 'lab-a', userId: 'u1', memberRole: 'praktikan', isActive: true },
    { laboratoryId: 'lab-a', userId: 'u2', memberRole: 'praktikan', isActive: true },
  ]),
  listenDashboardFines: (onData: (items: unknown[]) => void, onError: (message: string) => void) => {
    if (mockFinesError) onError(mockFinesError);
    else
      onData([
        {
          id: 's1_u1', userId: 'u1', userName: 'Budi', userNim: '123', sessionId: 's1', sessionTitle: 'Basis Data P1',
          sessionDate: mockDates().today, laboratoryId: 'lab-a', amount: 10000, status: 'success', paidAt: new Date(),
        },
      ]);
    return () => {};
  },
}));

beforeEach(() => {
  mockFinesError = null;
  mockAttendanceErrors = 0;
  mockFromCache = false;
});

it('menampilkan KPI, status lab, jadwal, dan keuangan denda lab kelolaan', async () => {
  await render(<AslabDashboardScreen />);

  expect(screen.getByLabelText('Jumlah Lab: 1')).toBeTruthy();
  expect(screen.getByLabelText('Jumlah Praktikan: 2')).toBeTruthy();
  expect(screen.getByText('Gedung A · Lantai 2 · A201')).toBeTruthy();
  // Satu sebagai badge status lab, satu sebagai judul bagian jadwal.
  expect(screen.getAllByText('Sedang Berlangsung')).toHaveLength(2);
  expect(screen.queryByText('Lab Lain')).toBeNull();
  expect(screen.getByText('Budi · 123')).toBeTruthy();
  expect(screen.getByText('Lunas')).toBeTruthy();
  expect(screen.getByText('Pemasukan terverifikasi Rp10.000')).toBeTruthy();
});

it('bar atas menampilkan logo Chrona, peran Aslab, dan avatar ke tab Akun', async () => {
  await render(<AslabDashboardScreen />);

  expect(screen.getByLabelText('Chrona')).toBeTruthy();
  expect(screen.getByText('Aslab')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Buka profil' }));
  expect(router.navigate).toHaveBeenCalledWith('/(aslab)/akun');
});

it('navigasi periode memindahkan sesi besok ke Akan Datang', async () => {
  await render(<AslabDashboardScreen />);
  expect(screen.getByText('Tidak ada jadwal mendatang pada periode ini.')).toBeTruthy();

  await fireEvent.press(screen.getByLabelText('Periode berikutnya'));

  expect(screen.queryByText('Tidak ada jadwal mendatang pada periode ini.')).toBeNull();
  expect(screen.getAllByText('Basis Data P2').length).toBeGreaterThan(0);
});

it('tetap menampilkan dashboard saat denda tidak bisa dibaca', async () => {
  mockFinesError = 'Akses ditolak.';
  await render(<AslabDashboardScreen />);

  expect(screen.getByText('Gedung A · Lantai 2 · A201')).toBeTruthy();
  expect(screen.getByText('Data denda tidak dapat dimuat. Akses ditolak.')).toBeTruthy();
});

it('menampilkan error dengan tombol coba lagi yang memasang ulang listener', async () => {
  mockAttendanceErrors = 1;
  await render(<AslabDashboardScreen />);

  expect(screen.getByText('Dashboard tidak dapat dimuat')).toBeTruthy();
  await fireEvent.press(screen.getByText('Coba lagi'));

  expect(screen.queryByText('Dashboard tidak dapat dimuat')).toBeNull();
  expect(screen.getByLabelText('Jumlah Lab: 1')).toBeTruthy();
});

it('menandai data cache saat offline, karena Firestore tidak melempar error', async () => {
  await render(<AslabDashboardScreen />);
  expect(screen.queryByText('Offline')).toBeNull();

  mockFromCache = true;
  await render(<AslabDashboardScreen />);
  expect(screen.getByText('Offline')).toBeTruthy();
  expect(screen.getByText('Data mungkin belum terbaru.')).toBeTruthy();
  expect(screen.getByLabelText('Jumlah Lab: 1')).toBeTruthy();
});
