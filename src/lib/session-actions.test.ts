import type { DocumentData, DocumentSnapshot } from 'firebase/firestore';
import { getDoc, onSnapshot, writeBatch } from 'firebase/firestore';

import { logActionInBatch } from '@/lib/firebase/audit';

import {
  bolehKelolaSesi,
  closeSession,
  hanyaSesiSendiri,
  listenSessionsByAsprak,
  openSession,
  pemanggilDari,
  type FirestoreSession,
} from './session-actions';

jest.mock('firebase/firestore', () => ({
  Timestamp: { fromDate: jest.fn((date: Date) => ({ ts: date.toISOString() })) },
  doc: jest.fn((_db: unknown, collectionName: string, id: string) => ({ collectionName, id })),
  getDoc: jest.fn(),
  writeBatch: jest.fn(),
  serverTimestamp: jest.fn(() => 'SERVER_TS'),
  onSnapshot: jest.fn(),
  collection: jest.fn(),
  query: jest.fn((...args: unknown[]) => args),
  where: jest.fn((...args: unknown[]) => args),
  orderBy: jest.fn(),
}));

jest.mock('@/lib/payment-service', () => ({
  assessAbsentFines: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('@/lib/firebase/firestore', () => ({
  getDb: jest.fn(() => ({})),
  COLLECTIONS: { sessions: 'sessions', laboratories: 'laboratories' },
}));

jest.mock('@/lib/firebase/audit', () => ({
  logActionInBatch: jest.fn(),
}));

const getDocMock = jest.mocked(getDoc);
const logActionMock = jest.mocked(logActionInBatch);
const batch = { update: jest.fn(), commit: jest.fn().mockResolvedValue(undefined) };
const updateDocMock = batch.update;

beforeEach(() => {
  getDocMock.mockReset();
  jest.mocked(writeBatch).mockReturnValue(batch as never);
});

function sessionSnapshot(
  status: string,
  laboratoryId?: string,
  extra: Record<string, unknown> = {}
): DocumentSnapshot<DocumentData> {
  return {
    exists: () => true,
    id: 's1',
    data: () => ({
      status,
      date: '2026-12-01',
      startTime: '08:00',
      assistantId: 'asprak-1',
      ...(laboratoryId === undefined ? {} : { laboratoryId }),
      ...extra,
    }),
  } as unknown as DocumentSnapshot<DocumentData>;
}

function laboratorySnapshot(
  isActive: boolean,
  policy: Record<string, unknown> = {}
): DocumentSnapshot<DocumentData> {
  return {
    exists: () => true,
    id: 'lab-a',
    data: () => ({ isActive, ...policy }),
  } as unknown as DocumentSnapshot<DocumentData>;
}

const missingSnapshot = {
  exists: () => false,
} as unknown as DocumentSnapshot<DocumentData>;

describe('openSession', () => {
  it('menolak sesi yang tidak ditemukan', async () => {
    getDocMock.mockResolvedValueOnce(missingSnapshot);

    await expect(openSession('s1')).resolves.toEqual({
      success: false,
      message: 'Sesi tidak ditemukan.',
    });
    expect(updateDocMock).not.toHaveBeenCalled();
  });

  it('menolak sesi yang statusnya bukan scheduled', async () => {
    getDocMock.mockResolvedValueOnce(sessionSnapshot('open'));

    const result = await openSession('s1');

    expect(result.success).toBe(false);
    expect(result.message).toContain('tidak bisa dibuka');
    expect(updateDocMock).not.toHaveBeenCalled();
  });

  it('menolak sesi scheduled tanpa laboratoryId (sesi lama)', async () => {
    getDocMock.mockResolvedValueOnce(sessionSnapshot('scheduled'));

    await expect(openSession('s1')).resolves.toEqual({
      success: false,
      message: 'Lengkapi laboratorium sesi terlebih dahulu.',
    });
    expect(updateDocMock).not.toHaveBeenCalled();
    expect(logActionMock).not.toHaveBeenCalled();
  });

  it('menolak sesi scheduled dengan laboratoryId kosong', async () => {
    getDocMock.mockResolvedValueOnce(sessionSnapshot('scheduled', '   '));

    const result = await openSession('s1');

    expect(result.success).toBe(false);
    expect(result.message).toBe('Lengkapi laboratorium sesi terlebih dahulu.');
    expect(updateDocMock).not.toHaveBeenCalled();
  });

  it('menolak sesi scheduled bila laboratorium nonaktif', async () => {
    getDocMock
      .mockResolvedValueOnce(sessionSnapshot('scheduled', 'lab-a'))
      .mockResolvedValueOnce(laboratorySnapshot(false));

    await expect(openSession('s1')).resolves.toEqual({
      success: false,
      message: 'Laboratorium sesi tidak aktif. Aktifkan laboratorium atau pilih laboratorium lain.',
    });
    expect(updateDocMock).not.toHaveBeenCalled();
    expect(logActionMock).not.toHaveBeenCalled();
  });

  it('menolak sesi scheduled bila dokumen laboratorium tidak ditemukan', async () => {
    getDocMock
      .mockResolvedValueOnce(sessionSnapshot('scheduled', 'lab-a'))
      .mockResolvedValueOnce(missingSnapshot);

    const result = await openSession('s1');

    expect(result.success).toBe(false);
    expect(result.message).toContain('tidak aktif');
    expect(updateDocMock).not.toHaveBeenCalled();
  });

  it('mengubah scheduled menjadi open, menghitung lateAfter dari waktu buka sesi (bukan startTime), dan menulis audit di batch yang sama', async () => {
    // 08:40 WIB (sesi tertunda 40 menit dari jadwal 08:00 WIB)
    jest.useFakeTimers().setSystemTime(new Date('2026-12-01T01:40:00.000Z'));
    getDocMock
      .mockResolvedValueOnce(sessionSnapshot('scheduled', 'lab-a'))
      .mockResolvedValueOnce(laboratorySnapshot(true, { gracePeriodMinutes: 10, lateFineAmount: 15_000 }));

    await expect(openSession('s1')).resolves.toEqual({
      success: true,
      message: 'Sesi berhasil dibuka.',
    });
    // 08:40 WIB + 10 menit = 08:50 WIB (01:50 UTC), bukan 08:10 WIB (01:10 UTC)
    expect(updateDocMock).toHaveBeenCalledWith(
        { collectionName: 'sessions', id: 's1' },
        {
          status: 'open',
          openedAt: 'SERVER_TS',
          gracePeriodMinutes: 10,
          lateFineAmount: 15_000,
          lateAfter: { ts: '2026-12-01T01:50:00.000Z' },
        }
    );
    expect(logActionMock).toHaveBeenCalledWith(
        batch,
        'OPEN_SESSION',
        'sessions',
        's1',
        { status: 'scheduled' },
        {
          status: 'open',
          gracePeriodMinutes: 10,
          lateFineAmount: 15_000,
          lateAfter: '2026-12-01T01:50:00.000Z',
        }
    );
    expect(batch.commit).toHaveBeenCalled();
  });

  it('lab lama tanpa kebijakan memakai default 15 menit dari waktu buka dan Rp10.000', async () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-12-01T01:40:00.000Z'));
    getDocMock
      .mockResolvedValueOnce(sessionSnapshot('scheduled', 'lab-a'))
      .mockResolvedValueOnce(laboratorySnapshot(true));

    await openSession('s1');

    // 08:40 WIB + 15 menit = 08:55 WIB (01:55 UTC)
    expect(updateDocMock).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          gracePeriodMinutes: 15,
          lateFineAmount: 10_000,
          lateAfter: { ts: '2026-12-01T01:55:00.000Z' },
        })
    );
  });

  it('tetap membuka sesi meskipun startTime non-standar atau tertunda dari jadwal', async () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-12-01T01:40:00.000Z'));
    getDocMock
      .mockResolvedValueOnce(sessionSnapshot('scheduled', 'lab-a', { startTime: '25:00' }))
      .mockResolvedValueOnce(laboratorySnapshot(true));

    const result = await openSession('s1');

    expect(result).toEqual({
      success: true,
      message: 'Sesi berhasil dibuka.',
    });
    expect(updateDocMock).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          status: 'open',
          lateAfter: { ts: '2026-12-01T01:55:00.000Z' },
        })
    );
  });

  it('menolak Asprak yang bukan penanggung jawab sesi', async () => {
    getDocMock.mockResolvedValueOnce(sessionSnapshot('scheduled', 'lab-a'));

    await expect(openSession('s1', { uid: 'asprak-2', role: 'asprak' })).resolves.toEqual({
      success: false,
      message: 'Sesi ini bukan tanggung jawab kamu.',
    });
    expect(updateDocMock).not.toHaveBeenCalled();
  });
});

describe('bolehKelolaSesi', () => {
  const sesi = { asprakIds: ['asprak-1'], assistantId: 'pembuat' };

  it('Asprak di asprakIds atau pembuat sesi lama boleh', () => {
    expect(bolehKelolaSesi(sesi, { uid: 'asprak-1', role: 'asprak' })).toBe(true);
    expect(bolehKelolaSesi(sesi, { uid: 'pembuat', role: 'asprak' })).toBe(true);
  });

  it('Asprak lain ditolak, Aslab dan Admin boleh', () => {
    expect(bolehKelolaSesi(sesi, { uid: 'asprak-2', role: 'asprak' })).toBe(false);
    expect(bolehKelolaSesi(sesi, { uid: 'x', role: 'aslab' })).toBe(true);
    expect(bolehKelolaSesi(sesi, { uid: 'x', role: 'asprak', isAdmin: true })).toBe(true);
  });
});

describe('hanyaSesiSendiri dan pemanggilDari', () => {
  it('hanya Asprak tanpa isAdmin yang dibatasi ke sesinya', () => {
    expect(hanyaSesiSendiri({ uid: 'a', role: 'asprak' })).toBe(true);
    expect(hanyaSesiSendiri({ uid: 'a', role: 'asprak', isAdmin: true })).toBe(false);
    expect(hanyaSesiSendiri({ uid: 'a', role: 'aslab' })).toBe(false);
    expect(hanyaSesiSendiri({ uid: 'a', role: 'admin' })).toBe(false);
    expect(hanyaSesiSendiri(undefined)).toBe(false);
  });

  it('membentuk pemanggil dari profil login', () => {
    expect(pemanggilDari({ id: 'u1', role: 'asprak', isAdmin: false })).toEqual({
      uid: 'u1',
      role: 'asprak',
      isAdmin: false,
    });
    expect(pemanggilDari(null)).toBeUndefined();
  });
});

describe('listenSessionsByAsprak', () => {
  function dokumen(id: string, date: string, startTime: string) {
    return { id, data: () => ({ date, startTime, status: 'scheduled' }) };
  }

  it('menggabungkan asprakIds dan sesi lama, tanpa duplikat, urut tanggal lalu jam', () => {
    const listeners: ((snap: unknown) => void)[] = [];
    jest.mocked(onSnapshot).mockImplementation(((_q: unknown, next: (snap: unknown) => void) => {
      listeners.push(next);
      return jest.fn();
    }) as never);
    const callback = jest.fn();

    listenSessionsByAsprak('asprak-1', callback);
    listeners[0]({ docs: [dokumen('b', '2026-12-02', '08:00'), dokumen('a', '2026-12-01', '10:00')] });
    expect(callback).not.toHaveBeenCalled();
    listeners[1]({ docs: [dokumen('a', '2026-12-01', '10:00'), dokumen('lama', '2026-12-01', '07:00')] });

    const ids = (callback.mock.calls[0][0] as FirestoreSession[]).map((s) => s.id);
    expect(ids).toEqual(['lama', 'a', 'b']);
  });
});

describe('closeSession', () => {
  it('menolak sesi yang tidak ditemukan', async () => {
    getDocMock.mockResolvedValueOnce(missingSnapshot);

    await expect(closeSession('s1')).resolves.toEqual({
      success: false,
      message: 'Sesi tidak ditemukan.',
    });
    expect(updateDocMock).not.toHaveBeenCalled();
  });

  it('menolak sesi yang belum dibuka', async () => {
    getDocMock.mockResolvedValueOnce(sessionSnapshot('scheduled'));

    const result = await closeSession('s1');

    expect(result.success).toBe(false);
    expect(result.message).toContain('tidak bisa ditutup');
    expect(updateDocMock).not.toHaveBeenCalled();
  });

  it('mengubah open menjadi closed, menulis audit log, dan memanggil assessAbsentFines', async () => {
    getDocMock.mockResolvedValueOnce(sessionSnapshot('open'));
    const { assessAbsentFines } = jest.requireMock('@/lib/payment-service');
    const mockAssess = jest.mocked(assessAbsentFines);

    await expect(closeSession('s1')).resolves.toEqual({
      success: true,
      message: 'Sesi berhasil ditutup.',
    });
    expect(updateDocMock).toHaveBeenCalledWith(
        { collectionName: 'sessions', id: 's1' },
        { status: 'closed', closedAt: 'SERVER_TS' }
    );
    expect(logActionMock).toHaveBeenCalledWith(
        batch,
        'CLOSE_SESSION',
        'sessions',
        's1',
        { status: 'open' },
        { status: 'closed' }
    );
    expect(mockAssess).toHaveBeenCalledWith('s1');
  });

  it('mengembalikan pesan aman saat Firestore gagal', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    getDocMock.mockRejectedValueOnce(new Error('network down'));

    await expect(closeSession('s1')).resolves.toEqual({
      success: false,
      message: 'Gagal menutup sesi. Coba lagi.',
    });
  });
});
