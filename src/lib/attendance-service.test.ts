import { collection, onSnapshot, query, setDoc, where } from 'firebase/firestore';
import { getFunctions, httpsCallable } from 'firebase/functions';

import { submitAttendanceViaTransaction } from '@/lib/attendance-fallback';

import {
  JALUR_PRESENSI,
  listenAllAttendance,
  listenMyAttendance,
  listenUserAttendance,
  submitAttendanceViaCallable,
  submitAttendanceWithLocation,
  toAttendanceRecord,
  toAttendanceRecordsForUser,
  type AttendanceDoc,
} from './attendance-service';

jest.mock('firebase/firestore', () => ({
  doc: jest.fn((_db: unknown, collectionName: string, id: string) => ({ collectionName, id })),
  getDoc: jest.fn(),
  setDoc: jest.fn(),
  serverTimestamp: jest.fn(() => 'SERVER_TS'),
  onSnapshot: jest.fn(),
  collection: jest.fn(),
  query: jest.fn(),
  where: jest.fn(),
  Timestamp: class Timestamp {},
}));

jest.mock('firebase/functions', () => ({
  getFunctions: jest.fn(() => 'FUNCTIONS'),
  httpsCallable: jest.fn(),
}));

jest.mock('@/lib/attendance-fallback', () => ({
  submitAttendanceViaTransaction: jest.fn(),
}));

jest.mock('@/lib/firebase/app', () => ({
  getFirebaseApp: jest.fn(() => 'APP'),
}));

jest.mock('@/lib/firebase/firestore', () => ({
  getDb: jest.fn(() => ({})),
  COLLECTIONS: { sessions: 'sessions', attendance: 'attendance' },
}));

const setDocMock = jest.mocked(setDoc);

describe('submitAttendanceViaCallable', () => {
  const httpsCallableMock = jest.mocked(httpsCallable);
  const posisi = { latitude: -7.0519, longitude: 110.4383, accuracyMeters: 12, mocked: false, timestamp: 1 };

  function callable(impl: () => Promise<unknown>) {
    const fn = jest.fn(impl);
    httpsCallableMock.mockReturnValueOnce(fn as unknown as ReturnType<typeof httpsCallable>);
    return fn;
  }

  it('meneruskan status terlambat dan tagihan dari callable', async () => {
    callable(async () => ({
      data: {
        attendanceId: 's1_u1',
        recordedAt: '2026-11-23T01:20:00.000Z',
        distanceMeters: 23,
        radiusMeters: 100,
        laboratoryId: 'lab-a',
        laboratoryName: 'Lab A201',
        attendanceStatus: 'present_late',
        lateMinutes: 5,
        fineId: 's1_u1',
        fineAmount: 10_000,
      },
    }));

    await expect(submitAttendanceViaCallable('s1', posisi)).resolves.toMatchObject({
      ok: true,
      attendanceStatus: 'present_late',
      lateMinutes: 5,
      fine: { id: 's1_u1', amount: 10_000 },
    });
  });

  it('memanggil callable di region asia-southeast2 dengan koordinat perangkat', async () => {
    const fn = callable(async () => ({
      data: {
        attendanceId: 's1_u1',
        recordedAt: '2026-11-23T01:07:00.000Z',
        distanceMeters: 23,
        radiusMeters: 100,
        laboratoryId: 'lab-a',
        laboratoryName: 'Lab A201',
      },
    }));

    await expect(submitAttendanceViaCallable('s1', posisi)).resolves.toEqual({
      ok: true,
      recordedAt: '2026-11-23T01:07:00.000Z',
      distanceMeters: 23,
      radiusMeters: 100,
      attendanceStatus: 'present_on_time',
      lateMinutes: 0,
      fine: null,
    });
    expect(jest.mocked(getFunctions)).toHaveBeenCalledWith('APP', 'asia-southeast2');
    expect(httpsCallableMock).toHaveBeenCalledWith('FUNCTIONS', 'submitAttendance');
    expect(fn).toHaveBeenCalledWith({
      sessionId: 's1',
      latitude: -7.0519,
      longitude: 110.4383,
      accuracyMeters: 12,
      mocked: false,
    });
    expect(setDocMock).not.toHaveBeenCalled();
  });

  it('mengembalikan penolakan server dengan pesan area absen', async () => {
    callable(async () => {
      throw Object.assign(new Error('luar area'), {
        code: 'functions/failed-precondition',
        details: { code: 'OUT_OF_RADIUS', distanceMeters: 140, radiusMeters: 100 },
      });
    });

    await expect(submitAttendanceViaCallable('s1', posisi)).resolves.toEqual({
      ok: false,
      code: 'OUT_OF_RADIUS',
      message: 'Kamu berada di luar area absen.',
      distanceMeters: 140,
      radiusMeters: 100,
    });
  });

  it('melaporkan masalah koneksi tanpa status sukses', async () => {
    callable(async () => {
      throw Object.assign(new Error('internal'), { code: 'functions/internal' });
    });

    await expect(submitAttendanceViaCallable('s1', posisi)).resolves.toMatchObject({
      ok: false,
      code: 'NETWORK',
      message: 'Koneksi bermasalah. Presensi tidak tercatat. Coba lagi.',
    });
  });
});

describe('submitAttendanceWithLocation', () => {
  it('memakai fallback transaksi selama project masih Spark', async () => {
    const posisi = { latitude: -7.0519, longitude: 110.4383, accuracyMeters: 12, mocked: false, timestamp: 1 };
    const profil = { id: 'u1', name: 'Bunga', nim: '24060123' };
    const hasil = { ok: true as const, recordedAt: '2026-11-23T01:07:00.000Z', distanceMeters: 0, radiusMeters: 100 };
    jest.mocked(submitAttendanceViaTransaction).mockResolvedValueOnce(hasil);

    expect(JALUR_PRESENSI).toBe('fallback');
    await expect(submitAttendanceWithLocation('s1', posisi, profil)).resolves.toEqual(hasil);
    expect(submitAttendanceViaTransaction).toHaveBeenCalledWith('s1', posisi, profil);
    expect(httpsCallable).not.toHaveBeenCalled();
  });
});

describe('listenMyAttendance', () => {
  it('meneruskan pesan galat listener yang sudah dipetakan', () => {
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    const onError = jest.fn();
    jest.mocked(onSnapshot).mockImplementationOnce(((_ref: unknown, _next: unknown, error: (e: unknown) => void) => {
      error({ code: 'permission-denied' });
      return () => {};
    }) as unknown as typeof onSnapshot);

    listenMyAttendance('s1', 'u1', jest.fn(), onError);

    expect(onError).toHaveBeenCalledWith('Kamu tidak punya akses untuk tindakan ini.');
  });
});

describe('pemetaan attendance', () => {
  const base: AttendanceDoc = {
    id: 's1_u1',
    sessionId: 's1',
    userId: 'u1',
    userName: 'Bunga',
    userNim: '231110002',
    recordedAt: '2026-11-20T01:05:00.000Z',
  };

  it('mengubah dokumen attendance menjadi record UI', () => {
    expect(toAttendanceRecord(base)).toEqual({
      id: 's1_u1',
      sessionId: 's1',
      userId: 'u1',
      userName: 'Bunga',
      timestamp: '2026-11-20T01:05:00.000Z',
    });
  });

  it('mengosongkan timestamp yang tidak dikenali tanpa melempar error', () => {
    expect(toAttendanceRecord({ ...base, recordedAt: 123 }).timestamp).toBe('');
    expect(toAttendanceRecord({ ...base, recordedAt: { toDate: () => new Date(NaN) } }).timestamp).toBe(
      ''
    );
  });

  it('menyaring record milik user yang diminta', () => {
    const other = { ...base, id: 's1_u2', userId: 'u2', userName: 'Aditya' };

    expect(toAttendanceRecordsForUser([base, other], 'u1')).toEqual([
      expect.objectContaining({ id: 's1_u1', userId: 'u1' }),
    ]);
  });
});

describe('listener attendance', () => {
  const onSnapshotMock = jest.mocked(onSnapshot);
  const collectionMock = jest.mocked(collection);
  const queryMock = jest.mocked(query);
  const whereMock = jest.mocked(where);

  beforeEach(() => {
    onSnapshotMock.mockReset();
    collectionMock.mockReturnValue({ kind: 'collection' } as never);
    whereMock.mockReturnValue({ kind: 'where' } as never);
    queryMock.mockReturnValue({ kind: 'query' } as never);
  });

  it('listenUserAttendance memakai filter userId dan memetakan dokumen', () => {
    const unsubscribe = jest.fn();
    onSnapshotMock.mockImplementation(((...args: unknown[]) => {
      const onNext = args[1] as (snapshot: unknown) => void;
      onNext({
        docs: [
          {
            id: 's1_u1',
            data: () => ({
              sessionId: 's1',
              userId: 'u1',
              userName: 'Bunga',
              userNim: '231110002',
              recordedAt: '2026-11-20T01:05:00.000Z',
            }),
          },
        ],
      });
      return unsubscribe;
    }) as never);

    const callback = jest.fn();
    const result = listenUserAttendance('u1', callback);

    expect(whereMock).toHaveBeenCalledWith('userId', '==', 'u1');
    expect(queryMock).toHaveBeenCalledWith({ kind: 'collection' }, { kind: 'where' });
    expect(callback).toHaveBeenCalledWith([
      {
        id: 's1_u1',
        sessionId: 's1',
        userId: 'u1',
        userName: 'Bunga',
        userNim: '231110002',
        recordedAt: '2026-11-20T01:05:00.000Z',
      },
    ]);
    expect(result).toBe(unsubscribe);
  });

  it('listenMyAttendance memakai query userId dan hanya mengembalikan sesi yang cocok', () => {
    const unsubscribe = jest.fn();
    onSnapshotMock.mockImplementation(((...args: unknown[]) => {
      const onNext = args[1] as (snapshot: unknown) => void;
      onNext({
        docs: [
          {
            id: 's1_u1',
            data: () => ({
              sessionId: 's1',
              userId: 'u1',
              userName: 'Bunga',
              userNim: '231110002',
              recordedAt: '2026-11-20T01:05:00.000Z',
            }),
          },
          {
            id: 's2_u1',
            data: () => ({
              sessionId: 's2',
              userId: 'u1',
              userName: 'Bunga',
              userNim: '231110002',
              recordedAt: '2026-11-21T01:05:00.000Z',
            }),
          },
        ],
      });
      return unsubscribe;
    }) as never);

    const callback = jest.fn();
    const result = listenMyAttendance('s1', 'u1', callback);

    expect(collectionMock).toHaveBeenCalledWith({}, 'attendance');
    expect(whereMock).toHaveBeenCalledWith('userId', '==', 'u1');
    expect(queryMock).toHaveBeenCalledWith(
      { kind: 'collection' },
      { kind: 'where' },
    );
    expect(callback).toHaveBeenCalledWith(
      expect.objectContaining({ id: 's1_u1', sessionId: 's1' }),
    );
    expect(result).toBe(unsubscribe);
  });

  it('listenAllAttendance membaca seluruh koleksi dan memetakan dokumen', () => {
    const unsubscribe = jest.fn();
    onSnapshotMock.mockImplementation(((...args: unknown[]) => {
      const onNext = args[1] as (snapshot: unknown) => void;
      onNext({
        docs: [
          {
            id: 's1_u1',
            data: () => ({
              sessionId: 's1',
              userId: 'u1',
              userName: 'Bunga',
              userNim: '231110002',
              recordedAt: '2026-11-20T01:05:00.000Z',
            }),
          },
        ],
      });
      return unsubscribe;
    }) as never);

    const callback = jest.fn();
    const result = listenAllAttendance(callback);

    expect(queryMock).not.toHaveBeenCalled();
    expect(onSnapshotMock).toHaveBeenCalledWith(
      { kind: 'collection' },
      expect.any(Function),
      expect.any(Function)
    );
    expect(callback).toHaveBeenCalledWith([
      {
        id: 's1_u1',
        sessionId: 's1',
        userId: 'u1',
        userName: 'Bunga',
        userNim: '231110002',
        recordedAt: '2026-11-20T01:05:00.000Z',
      },
    ]);
    expect(result).toBe(unsubscribe);
  });
});
