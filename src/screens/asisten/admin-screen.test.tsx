import { fireEvent, render, screen } from '@testing-library/react-native';
import { onSnapshot, writeBatch } from 'firebase/firestore';
import React from 'react';

import { logActionInBatch } from '@/lib/firebase/audit';

import { AdminScreen } from './admin-screen';

jest.mock('firebase/firestore', () => ({
  collection: jest.fn(),
  doc: jest.fn((_db: unknown, col: string, id: string) => ({ col, id })),
  onSnapshot: jest.fn(),
  orderBy: jest.fn(),
  query: jest.fn(),
  serverTimestamp: jest.fn(() => 'SERVER_TS'),
  writeBatch: jest.fn(),
}));

jest.mock('@/context/auth-context', () => ({
  useAuth: () => ({ profile: { id: 'adm-1', name: 'Admin', role: 'asprak', isAdmin: true } }),
}));
jest.mock('@/context/tab-bar-inset', () => ({ useTabBarInset: () => 0 }));
jest.mock('@/screens/shared/components/hero-card', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return { HeroCard: ({ children }: { children: React.ReactNode }) => <View>{children}</View> };
});
jest.mock('./components/assistant-screen', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return { AssistantSurface: ({ children }: { children: React.ReactNode }) => <View>{children}</View> };
});
jest.mock('./components/assistant-sheet', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    AssistantSheet: ({ children }: { children: (close: (fn?: () => void) => void) => React.ReactNode }) => (
      <View>{children(fn => fn?.())}</View>
    ),
  };
});
jest.mock('./components/schedule-icon', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return { ScheduleIcon: () => <View /> };
});
jest.mock('@/lib/firebase/firestore', () => ({
  getDb: jest.fn(() => ({})),
  COLLECTIONS: { users: 'users' },
}));
jest.mock('@/lib/firebase/audit', () => ({ logActionInBatch: jest.fn() }));

const onSnapshotMock = jest.mocked(onSnapshot);
const writeBatchMock = jest.mocked(writeBatch);
const logActionInBatchMock = jest.mocked(logActionInBatch);

const batch = { update: jest.fn(), commit: jest.fn().mockResolvedValue(undefined) };

function userDoc(id: string, name: string, nim: string, email: string, role: string, isAdmin = false) {
  return {
    id,
    data: () => ({ name, nim, email, role, isAdmin }),
  };
}

describe('AdminScreen (Sprint 4 aslab/asprak)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    writeBatchMock.mockReturnValue(batch as never);
    onSnapshotMock.mockImplementation((_q, onNext: any) => {
      onNext({
        docs: [
          userDoc('u-p', 'Budi', '001', 'budi@test.local', 'praktikan'),
          userDoc('u-ap', 'Siti', 'A01', 'siti@test.local', 'asprak'),
          userDoc('u-al', 'Rina', 'L01', 'rina@test.local', 'aslab'),
        ],
      });
      return () => {};
    });
  });

  it('menampilkan metrik Aslab dan dapat menetapkan Asprak menjadi Aslab', async () => {
    await render(<AdminScreen />);

    expect(screen.getByLabelText('Aslab, 1 akun')).toBeTruthy();

    await fireEvent.press(screen.getByLabelText('Jadikan Siti sebagai Aslab'));

    expect(screen.getByText('A01 · siti@test.local')).toBeTruthy();
    expect(screen.getByText('Asisten → Aslab')).toBeTruthy();

    await fireEvent.press(screen.getByLabelText('Jadikan Siti sebagai Aslab', { exact: true }));

    expect(batch.update).toHaveBeenCalledWith(
      { col: 'users', id: 'u-ap' },
      expect.objectContaining({ role: 'aslab', roleUpdatedBy: 'adm-1' })
    );
    expect(logActionInBatchMock).toHaveBeenCalledWith(
      batch,
      'promote',
      'users',
      'u-ap',
      { role: 'asprak' },
      { role: 'aslab' }
    );
  });

  it('dapat mencabut peran Aslab kembali menjadi Asprak dengan gaya konfirmasi demote', async () => {
    await render(<AdminScreen />);

    await fireEvent.press(screen.getByLabelText('Jadikan Rina sebagai Asprak'));
    expect(screen.getByText('L01 · rina@test.local')).toBeTruthy();
    expect(screen.getByText('Aslab → Asisten')).toBeTruthy();

    await fireEvent.press(screen.getByText('Ya, jadikan Asisten'));

    expect(batch.update).toHaveBeenCalledWith(
      { col: 'users', id: 'u-al' },
      expect.objectContaining({ role: 'asprak', roleUpdatedBy: 'adm-1' })
    );
    expect(logActionInBatchMock).toHaveBeenCalledWith(
      batch,
      'demote',
      'users',
      'u-al',
      { role: 'aslab' },
      { role: 'asprak' }
    );
  });
});
