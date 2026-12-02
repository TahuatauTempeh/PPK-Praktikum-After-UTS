import { act, renderHook } from '@testing-library/react-native';
import { onSnapshot } from 'firebase/firestore';

import { useAuth } from '@/context/auth-context';

import { useSesiIzin } from './use-sesi-izin';

jest.mock('firebase/firestore', () => ({
  collection: jest.fn(() => 'sessions'),
  onSnapshot: jest.fn(),
}));
jest.mock('@/lib/firebase/firestore', () => ({
  COLLECTIONS: { sessions: 'sessions' },
  getDb: jest.fn(() => ({})),
}));
jest.mock('@/lib/firebase/audit', () => ({ logActionInBatch: jest.fn() }));
jest.mock('@/lib/class-service', () => ({
  getAllClasses: jest.fn(() => Promise.resolve([])),
}));
jest.mock('@/context/auth-context', () => ({ useAuth: jest.fn() }));

const dokumen = [
  { id: 's1', data: () => ({ title: 'Sesi 1', date: '2026-12-02', asprakIds: ['asprak-1'], assistantId: 'x' }) },
  { id: 's2', data: () => ({ title: 'Sesi 2', date: '2026-12-02', asprakIds: ['asprak-2'], assistantId: 'y' }) },
  // Sesi lama tanpa asprakIds tetap milik pembuatnya.
  { id: 's3', data: () => ({ title: 'Sesi 3', date: '2026-12-02', assistantId: 'asprak-1' }) },
];

const izin = [
  { id: 'i1', sessionId: 's1' },
  { id: 'i2', sessionId: 's2' },
  { id: 'i3', sessionId: 's3' },
];

function masukSebagai(profile: { id: string; role: string; isAdmin?: boolean }) {
  jest.mocked(useAuth).mockReturnValue({ profile } as never);
}

let kirim: (snap: unknown) => void = () => {};

beforeEach(() => {
  jest.mocked(onSnapshot).mockImplementation(((_ref: unknown, next: (snap: unknown) => void) => {
    kirim = next;
    return jest.fn();
  }) as never);
});

describe('useSesiIzin', () => {
  it('Asprak hanya melihat sesi dan izin tanggung jawabnya (FR-ASPRAK-01, 04)', async () => {
    masukSebagai({ id: 'asprak-1', role: 'asprak', isAdmin: false });
    const { result } = await renderHook(() => useSesiIzin());

    // Sebelum daftar sesi siap, izin sesi lain tidak boleh sempat tampil.
    expect(result.current.terbatas).toBe(true);
    expect(result.current.saringMilikSaya(izin)).toEqual([]);

    await act(async () => kirim({ docs: dokumen }));

    expect(result.current.sessions.map((s) => s.id)).toEqual(['s1', 's3']);
    expect(result.current.saringMilikSaya(izin).map((i) => i.id)).toEqual(['i1', 'i3']);
  });

  it('Aslab melihat semua sesi dan izin', async () => {
    masukSebagai({ id: 'aslab-1', role: 'aslab', isAdmin: false });
    const { result } = await renderHook(() => useSesiIzin());

    await act(async () => kirim({ docs: dokumen }));

    expect(result.current.terbatas).toBe(false);
    expect(result.current.sessions).toHaveLength(3);
    expect(result.current.saringMilikSaya(izin)).toHaveLength(3);
  });
});
