import { renderHook } from '@testing-library/react-native';

import { useAuth } from '@/context/auth-context';
import { listenAllAttendance } from '@/lib/attendance-service';

import { useAssistantRecapData } from './use-assistant-data';

jest.mock('@/context/auth-context', () => ({ useAuth: jest.fn() }));
jest.mock('@/lib/firebase/audit', () => ({ logActionInBatch: jest.fn() }));
jest.mock('@/lib/class-service', () => ({ listenAllClasses: jest.fn(() => jest.fn()) }));
jest.mock('@/lib/enrollment-service', () => ({ listenAllEnrollments: jest.fn(() => jest.fn()) }));
jest.mock('@/lib/attendance-service', () => ({ listenAllAttendance: jest.fn() }));
jest.mock('@/lib/useSessionFirestore', () => {
  const firestoreSessions = [
    mockSesi('s1', { asprakIds: ['asprak-1'] }),
    mockSesi('s2', { asprakIds: ['asprak-2'] }),
    // Sesi lama tanpa asprakIds tetap milik pembuatnya.
    mockSesi('s3', { assistantId: 'asprak-1' }),
  ];
  return { useFirestoreSchedule: () => ({ firestoreSessions, loading: false, error: null }) };
});

function mockSesi(id: string, ubah: Record<string, unknown>) {
  return {
    id,
    classId: 'c1',
    title: `Sesi ${id}`,
    date: '2026-12-02',
    startTime: '08:00',
    endTime: '10:00',
    room: 'Lab A',
    assistantId: 'lain',
    status: 'open',
    createdAt: null,
    ...ubah,
  };
}

function presensi(sessionId: string) {
  return { id: `${sessionId}_p1`, sessionId, userId: 'p1', userName: 'P1', userNim: '1', recordedAt: null };
}

beforeEach(() => {
  jest.mocked(listenAllAttendance).mockImplementation(((onData: (docs: unknown[]) => void) => {
    onData([presensi('s1'), presensi('s2'), presensi('s3')]);
    return jest.fn();
  }) as never);
});

describe('useAssistantRecapData', () => {
  it('Asprak hanya melihat sesi dan presensi tanggung jawabnya di jadwal dan rekap (FR-ASPRAK-01)', async () => {
    jest.mocked(useAuth).mockReturnValue({ profile: { id: 'asprak-1', role: 'asprak', isAdmin: false } } as never);
    const { result } = await renderHook(() => useAssistantRecapData());

    expect(result.current.sessions.map((s) => s.id)).toEqual(['s1', 's3']);
    expect(result.current.attendance.map((a) => a.sessionId)).toEqual(['s1', 's3']);
  });

  it('Aslab tetap melihat semua sesi', async () => {
    jest.mocked(useAuth).mockReturnValue({ profile: { id: 'aslab-1', role: 'aslab', isAdmin: false } } as never);
    const { result } = await renderHook(() => useAssistantRecapData());

    expect(result.current.sessions).toHaveLength(3);
    expect(result.current.attendance).toHaveLength(3);
  });
});
