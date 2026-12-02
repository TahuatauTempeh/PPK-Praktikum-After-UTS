import { fireEvent, render, screen } from '@testing-library/react-native';
import React from 'react';

import { listenAllEnrollments } from '@/lib/enrollment-service';
import { listenSessionFines } from '@/lib/fine-service';
import { useSessionManage } from '@/lib/useSessionFirestore';

import SesiDetailScreen from './sesi-detail-screen';

let mockProfile: Record<string, unknown> = { id: 'asprak-1', role: 'asprak', isAdmin: false };

jest.mock('@/context/auth-context', () => ({ useAuth: () => ({ profile: mockProfile }) }));
jest.mock('@/lib/useSessionFirestore', () => ({ useSessionManage: jest.fn() }));
// session-actions dipakai untuk bolehKelolaSesi; audit (dan Firebase Auth) tidak dibutuhkan di sini.
jest.mock('@/lib/firebase/audit', () => ({ logActionInBatch: jest.fn() }));
jest.mock('@/lib/enrollment-service', () => ({ listenAllEnrollments: jest.fn() }));
jest.mock('@/lib/fine-service', () => ({
  ...jest.requireActual('@/lib/fine-service'),
  listenSessionFines: jest.fn(),
}));
jest.mock('@/screens/asisten/components/assistant-screen', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    AssistantScreen: ({ children, footer }: { children: React.ReactNode; footer?: React.ReactNode }) => (
      <View>
        {children}
        {footer}
      </View>
    ),
  };
});
jest.mock('@/screens/asisten/components/session-confirmation', () => {
  const { Pressable, Text } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    SessionConfirmation: ({ mode, onConfirm }: { mode: string; onConfirm: () => void }) => (
      <Pressable onPress={onConfirm}>
        <Text>{`Konfirmasi ${mode}`}</Text>
      </Pressable>
    ),
  };
});

const openSession = jest.fn().mockResolvedValue({ success: true, message: 'Sesi berhasil dibuka.' });
const closeSession = jest.fn().mockResolvedValue({ success: true, message: 'Sesi berhasil ditutup.' });

function siapkan(session: Record<string, unknown> | null, attendanceRecords: unknown[] = []) {
  jest.mocked(useSessionManage).mockReturnValue({
    session: session as never,
    loading: false,
    attendanceRecords: attendanceRecords as never,
    openSession,
    closeSession,
  });
}

const SESI = {
  id: 's1',
  classId: 'c1',
  title: 'Basis Data: Normalisasi',
  date: '2026-12-01',
  startTime: '08:00',
  endTime: '10:00',
  room: 'A201',
  assistantId: 'pembuat',
  asprakIds: ['asprak-1'],
  status: 'open',
  lateFineAmount: 10_000,
  lateAfter: { toDate: () => new Date('2026-12-01T01:15:00.000Z') },
};

beforeEach(() => {
  mockProfile = { id: 'asprak-1', role: 'asprak', isAdmin: false };
  jest.mocked(listenAllEnrollments).mockImplementation(((cb: (items: unknown[]) => void) => {
    cb([
      { id: 'c1_p1', classId: 'c1', userId: 'p1', userName: 'Ayu', enrolledAt: '' },
      { id: 'c1_p2', classId: 'c1', userId: 'p2', userName: 'Bima', enrolledAt: '' },
      { id: 'c1_p3', classId: 'c1', userId: 'p3', userName: 'Citra', enrolledAt: '' },
      { id: 'c1_p4', classId: 'c1', userId: 'p4', userName: 'Dewi', enrolledAt: '' },
    ]);
    return jest.fn();
  }) as never);
  jest.mocked(listenSessionFines).mockImplementation(((_id: string, cb: (items: unknown[]) => void) => {
    cb([{ id: 's1_p2', amount: 15_000 }]);
    return jest.fn();
  }) as never);
});

it('menampilkan empat status presensi, batas tepat waktu, dan denda', async () => {
  siapkan(SESI, [
    { id: 's1_p1', userId: 'p1', userName: 'Ayu', attendanceStatus: 'present_on_time', recordedAt: '2026-12-01T01:05:00.000Z' },
    {
      id: 's1_p2', userId: 'p2', userName: 'Bima', attendanceStatus: 'present_late', lateMinutes: 7,
      fineId: 's1_p2', recordedAt: '2026-12-01T01:22:00.000Z',
    },
    { id: 's1_p3', userId: 'p3', userName: 'Citra', attendanceStatus: 'excused', fineId: null },
  ]);

  await render(<SesiDetailScreen sessionId="s1" onBack={jest.fn()} />);

  expect(screen.getByLabelText('Tepat Waktu: 1')).toBeTruthy();
  expect(screen.getByLabelText('Terlambat: 1')).toBeTruthy();
  expect(screen.getByLabelText('Izin (Bebas Denda): 1')).toBeTruthy();
  expect(screen.getByLabelText('Belum Hadir: 1')).toBeTruthy();
  expect(screen.getByText('Presensi praktikan (2 hadir dari 4)')).toBeTruthy();
  expect(screen.getByTestId('asprak-batas-tepat-waktu')).toHaveTextContent(
    'Batas tepat waktu 08.15 WIB · Denda terlambat Rp10.000'
  );
  expect(screen.getByText(/Terlambat 7 menit · Denda Rp15\.000/)).toBeTruthy();
  expect(screen.getByText('Tidak hadir, bebas denda')).toBeTruthy();
  expect(screen.getByText('Belum presensi')).toBeTruthy();
});

it('sesi ditutup menandai praktikan yang belum presensi sebagai Tidak Hadir', async () => {
  siapkan({ ...SESI, status: 'closed' }, [
    {
      id: 's1_p2', userId: 'p2', userName: 'Bima', attendanceStatus: 'present_late', lateMinutes: 7,
      fineId: 's1_p2', recordedAt: '2026-12-01T01:22:00.000Z',
    },
  ]);

  await render(<SesiDetailScreen sessionId="s1" onBack={jest.fn()} />);

  expect(screen.getByLabelText(/^Tidak Hadir: \d+$/)).toBeTruthy();
  expect(screen.queryByLabelText(/^Belum Hadir/)).toBeNull();
  expect(screen.getAllByText('Tidak presensi sampai sesi ditutup').length).toBeGreaterThan(0);
  expect(screen.queryByText('Belum presensi')).toBeNull();
  expect(screen.getByLabelText('Terlambat: 1')).toBeTruthy();
});

it('menutup sesi lewat konfirmasi dan menampilkan hasilnya', async () => {
  siapkan(SESI);
  await render(<SesiDetailScreen sessionId="s1" onBack={jest.fn()} />);

  await fireEvent.press(screen.getByTestId('asprak-tutup-sesi'));
  await fireEvent.press(screen.getByText('Konfirmasi close'));

  expect(closeSession).toHaveBeenCalled();
  expect(await screen.findByText('Sesi berhasil ditutup.')).toBeTruthy();
});

it('sesi terjadwal menampilkan tombol Buka Sesi', async () => {
  siapkan({ ...SESI, status: 'scheduled', lateAfter: undefined });
  await render(<SesiDetailScreen sessionId="s1" onBack={jest.fn()} />);

  expect(screen.getByText('Buka Sesi')).toBeTruthy();
  expect(screen.queryByTestId('asprak-batas-tepat-waktu')).toBeNull();
});

it('menolak sesi yang bukan tanggung jawab Asprak ini', async () => {
  mockProfile = { id: 'asprak-2', role: 'asprak', isAdmin: false };
  siapkan(SESI);
  await render(<SesiDetailScreen sessionId="s1" onBack={jest.fn()} />);

  expect(screen.getByText('Bukan sesi kamu')).toBeTruthy();
  expect(screen.queryByTestId('asprak-tutup-sesi')).toBeNull();
});
