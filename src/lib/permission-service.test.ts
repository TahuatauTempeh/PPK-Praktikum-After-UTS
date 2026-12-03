import type { DocumentData, DocumentSnapshot } from 'firebase/firestore';
import {
  Timestamp,
  collection,
  doc,
  getDoc,
  getDocs,
  runTransaction,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';

import { logActionInBatch, logActionInTransaction } from '@/lib/firebase/audit';

import { ajukanIzin, pesanGalatIzin, tinjauIzin, toPermissionRequest } from './permission-service';

jest.mock('firebase/firestore', () => {
  class MockTimestamp {
    private readonly milidetik: number;

    constructor(ms: number) {
      this.milidetik = ms;
    }

    toMillis() {
      return this.milidetik;
    }

    static fromDate(date: Date) {
      return new MockTimestamp(date.getTime());
    }
  }

  return {
    Timestamp: MockTimestamp,
    collection: jest.fn(),
    doc: jest.fn(),
    getDoc: jest.fn(),
    getDocs: jest.fn(),
    limit: jest.fn(),
    onSnapshot: jest.fn(),
    query: jest.fn(),
    runTransaction: jest.fn(),
    serverTimestamp: jest.fn(),
    where: jest.fn(),
    writeBatch: jest.fn(),
  };
});

jest.mock('@/lib/firebase/audit', () => ({
  logActionInBatch: jest.fn(),
  logActionInTransaction: jest.fn(),
}));

jest.mock('@/lib/firebase/firestore', () => ({
  getDb: jest.fn(() => ({})),
  COLLECTIONS: { permissionRequests: 'permissionRequests', attendance: 'attendance', users: 'users', sessions: 'sessions' },
}));

jest.mock('@/lib/firebase/errors', () => ({
  mapFirebaseError: jest.fn(() => ({ code: 'unknown', message: 'Pesan Firebase.' })),
}));

jest.mock('@/lib/payment-service', () => ({
  assessRejectedPermissionFine: jest.fn().mockResolvedValue(undefined),
  assessAbsentFines: jest.fn().mockResolvedValue(undefined),
}));

function snapshot(
  id: string,
  data: Record<string, unknown>,
  hasPendingWrites = false
): DocumentSnapshot<DocumentData> {
  return {
    id,
    data: () => data,
    metadata: { hasPendingWrites },
  } as unknown as DocumentSnapshot<DocumentData>;
}

describe('toPermissionRequest', () => {
  it('menormalkan dokumen izin yang lengkap', () => {
    const izin = toPermissionRequest(
      snapshot(
        'p1',
        {
          sessionId: 's1',
          userId: 'u1',
          userName: 'Bunga Maharani',
          reason: 'Sakit dan sudah memberi surat.',
          aiLabel: 'positif',
          aiConfidence: 0.8,
          status: 'pending',
          reviewedBy: null,
          reviewedAt: null,
          reviewNote: null,
          createdAt: Timestamp.fromDate(new Date(1_000)),
        },
        true
      )
    );

    expect(izin).toMatchObject({
      id: 'p1',
      sessionId: 's1',
      userId: 'u1',
      userName: 'Bunga Maharani',
      reason: 'Sakit dan sudah memberi surat.',
      status: 'pending',
      reviewedBy: null,
      reviewNote: null,
      menungguServer: true,
    });
    expect(izin.createdAt).toBeInstanceOf(Timestamp);
    // Dokumen lama masih punya hasil AI; izin tidak lagi memakai AI, jadi field itu dibuang.
    expect(izin).not.toHaveProperty('aiLabel');
    expect(izin).not.toHaveProperty('aiConfidence');
  });

  it('mengganti nilai yang tidak dikenal dengan default aman', () => {
    const izin = toPermissionRequest(
      snapshot('p2', {
        status: 'menunggu',
        reviewedBy: '',
        createdAt: '2026-11-20',
      })
    );

    expect(izin.status).toBe('pending');
    expect(izin.reviewedBy).toBeNull();
    expect(izin.createdAt).toBeNull();
    expect(izin.menungguServer).toBe(false);
  });
});

describe('pesanGalatIzin', () => {
  it('memakai pesan khusus untuk galat izin', () => {
    expect(pesanGalatIzin({ code: 'izin/duplikat' })).toBe(
      'Kamu sudah mengajukan izin untuk sesi ini.'
    );
    expect(pesanGalatIzin({ code: 'izin/sudah-ditinjau' })).toBe(
      'Izin ini sudah ditinjau asisten lain.'
    );
  });

  it('jatuh ke pemetaan galat Firebase untuk kode lain', () => {
    expect(pesanGalatIzin({ code: 'auth/invalid-email' })).toBe('Pesan Firebase.');
    expect(pesanGalatIzin(new Error('jaringan'))).toBe('Pesan Firebase.');
  });
});

describe('ajukanIzin', () => {
  const batch = {
    set: jest.fn(),
    update: jest.fn(),
    commit: jest.fn(),
  };

  beforeEach(() => {
    jest.mocked(collection).mockReturnValue({ path: 'permissionRequests' } as never);
    jest.mocked(doc).mockReturnValue({ id: 'p-baru' } as never);
    jest.mocked(serverTimestamp).mockReturnValue('SERVER_TS' as never);
    jest.mocked(getDoc).mockResolvedValue({ exists: () => false, data: () => undefined } as never);
    jest.mocked(getDocs).mockResolvedValue({ empty: true } as never);
    batch.commit.mockResolvedValue(undefined);
    jest.mocked(writeBatch).mockReturnValue(batch as never);
  });

  it('menyimpan izin pending dan audit log tanpa field AI', async () => {
    const hasil = await ajukanIzin({
      sessionId: 's1',
      userId: 'u1',
      userName: 'Bunga Maharani',
      reason: '  Sakit demam dan harus istirahat.  ',
      sesiBerizin: new Set(),
    });

    const payloadHarapan = {
      sessionId: 's1',
      userId: 'u1',
      userName: 'Bunga Maharani',
      reason: 'Sakit demam dan harus istirahat.',
      status: 'pending',
      reviewedBy: null,
      reviewedAt: null,
      reviewNote: null,
    };

    expect(batch.set).toHaveBeenCalledWith(
      { id: 'p-baru' },
      { ...payloadHarapan, createdAt: 'SERVER_TS' }
    );
    const payloadTulis = batch.set.mock.calls[0][1] as Record<string, unknown>;
    expect(payloadTulis).not.toHaveProperty('aiLabel');
    expect(payloadTulis).not.toHaveProperty('aiConfidence');

    expect(logActionInBatch).toHaveBeenCalledWith(
      batch,
      'CREATE',
      'permissionRequests',
      'p-baru',
      null,
      payloadHarapan
    );
    expect(batch.commit).toHaveBeenCalledTimes(1);
    expect(hasil).toEqual({
      izin: {
        id: 'p-baru',
        ...payloadHarapan,
        createdAt: null,
        menungguServer: false,
      },
      tertunda: false,
    });
    expect(hasil.izin).not.toHaveProperty('aiLabel');
    expect(hasil.izin).not.toHaveProperty('aiConfidence');
  });

  it('menolak input tidak valid tanpa menyentuh Firestore', async () => {
    await expect(
      ajukanIzin({
        sessionId: '',
        userId: 'u1',
        userName: 'Bunga Maharani',
        reason: 'Sakit demam dan harus istirahat.',
        sesiBerizin: new Set(),
      })
    ).rejects.toMatchObject({ code: 'izin/tidak-valid' });

    await expect(
      ajukanIzin({
        sessionId: 's1',
        userId: 'u1',
        userName: 'Bunga Maharani',
        reason: '  singkat  ',
        sesiBerizin: new Set(),
      })
    ).rejects.toMatchObject({ code: 'izin/tidak-valid' });

    expect(getDocs).not.toHaveBeenCalled();
    expect(writeBatch).not.toHaveBeenCalled();
  });

  it('menolak pengajuan ganda dari perangkat maupun server', async () => {
    await expect(
      ajukanIzin({
        sessionId: 's1',
        userId: 'u1',
        userName: 'Bunga Maharani',
        reason: 'Sakit demam dan harus istirahat.',
        sesiBerizin: new Set(['s1']),
      })
    ).rejects.toMatchObject({ code: 'izin/duplikat' });

    expect(getDocs).not.toHaveBeenCalled();

    jest.mocked(getDocs).mockResolvedValueOnce({ empty: false } as never);
    await expect(
      ajukanIzin({
        sessionId: 's1',
        userId: 'u1',
        userName: 'Bunga Maharani',
        reason: 'Sakit demam dan harus istirahat.',
        sesiBerizin: new Set(),
      })
    ).rejects.toMatchObject({ code: 'izin/duplikat' });

    expect(writeBatch).not.toHaveBeenCalled();
  });

  it('menolak pengajuan izin pada sesi yang sudah ditutup', async () => {
    jest.mocked(getDoc).mockResolvedValueOnce({
      exists: () => true,
      data: () => ({ status: 'closed' }),
    } as never);

    await expect(
      ajukanIzin({
        sessionId: 's-closed',
        userId: 'u1',
        userName: 'Bunga Maharani',
        reason: 'Sakit demam dan harus istirahat.',
        sesiBerizin: new Set(),
      })
    ).rejects.toMatchObject({ code: 'izin/tidak-valid' });

    expect(writeBatch).not.toHaveBeenCalled();
  });

  it('mengizinkan pengajuan izin bila server sesi tidak terjangkau (offline)', async () => {
    jest.mocked(getDoc).mockRejectedValueOnce({ code: 'unavailable' } as never);
    jest.mocked(getDocs).mockResolvedValueOnce({ empty: true } as never);

    const hasil = await ajukanIzin({
      sessionId: 's-offline',
      userId: 'u1',
      userName: 'Bunga Maharani',
      reason: 'Sakit demam dan harus istirahat.',
      sesiBerizin: new Set(),
    });

    expect(hasil.izin.sessionId).toBe('s-offline');
    expect(batch.set).toHaveBeenCalled();
  });
});

describe('tinjauIzin', () => {
  type Data = Record<string, unknown>;
  let db: Record<string, Data | undefined>;
  let ditulis: { jenis: 'set' | 'update'; path: string; data: Data }[];

  function siapkan(ubah: Record<string, Data | undefined> = {}) {
    db = {
      'permissionRequests/izin-1': {
        sessionId: 's1',
        userId: 'p3',
        userName: 'Citra',
        reason: 'Sakit demam sejak pagi.',
        status: 'pending',
      },
      'users/p3': { nim: '24060333' },
      ...ubah,
    };
    ditulis = [];
    jest.mocked(serverTimestamp).mockReturnValue('SERVER_TS' as never);
    jest.mocked(doc).mockImplementation(((_db: unknown, nama: string, id: string) => ({ path: `${nama}/${id}` })) as never);
    jest.mocked(runTransaction).mockImplementation((async (_db: unknown, fn: (tx: unknown) => Promise<unknown>) => {
      const pending: typeof ditulis = [];
      const tx = {
        get: async (ref: { path: string }) => ({
          id: ref.path.split('/')[1],
          exists: () => db[ref.path] !== undefined,
          data: () => db[ref.path],
          metadata: { hasPendingWrites: false },
        }),
        set: (ref: { path: string }, data: Data) => pending.push({ jenis: 'set', path: ref.path, data }),
        update: (ref: { path: string }, data: Data) => pending.push({ jenis: 'update', path: ref.path, data }),
      };
      const hasil = await fn(tx);
      ditulis.push(...pending);
      return hasil;
    }) as never);
  }

  it('izin diterima mencatat presensi excused tanpa denda dalam transaksi yang sama', async () => {
    siapkan();

    await tinjauIzin({ id: 'izin-1', keputusan: 'approved', catatan: ' Semoga lekas sembuh ', reviewerId: 'a1' });

    expect(ditulis).toEqual([
      {
        jenis: 'update',
        path: 'permissionRequests/izin-1',
        data: { status: 'approved', reviewedBy: 'a1', reviewNote: 'Semoga lekas sembuh', reviewedAt: 'SERVER_TS' },
      },
      {
        jenis: 'set',
        path: 'attendance/s1_p3',
        data: {
          sessionId: 's1',
          userId: 'p3',
          userName: 'Citra',
          userNim: '24060333',
          attendanceStatus: 'excused',
          lateMinutes: 0,
          fineId: null,
          source: 'permission',
          permissionId: 'izin-1',
          recordedBy: 'a1',
          recordedAt: 'SERVER_TS',
        },
      },
    ]);
    expect(ditulis.some((w) => w.path.startsWith('fines/'))).toBe(false);
    expect(jest.mocked(logActionInTransaction).mock.calls.map((c) => c[1])).toEqual([
      'UPDATE',
      'EXCUSE_ATTENDANCE',
    ]);
  });

  it('izin ditolak tidak membuat presensi', async () => {
    siapkan();

    await tinjauIzin({ id: 'izin-1', keputusan: 'rejected', catatan: '', reviewerId: 'a1' });

    expect(ditulis.map((w) => w.path)).toEqual(['permissionRequests/izin-1']);
    expect(ditulis[0].data).toMatchObject({ status: 'rejected', reviewNote: null });
  });

  it('izin ditolak memanggil assessRejectedPermissionFine (best-effort)', async () => {
    siapkan();
    const { assessRejectedPermissionFine } = jest.requireMock('@/lib/payment-service');
    const mockAssess = jest.mocked(assessRejectedPermissionFine);

    await tinjauIzin({ id: 'izin-1', keputusan: 'rejected', catatan: '', reviewerId: 'a1' });

    expect(mockAssess).toHaveBeenCalledWith('izin-1');
  });

  it('menolak menerima izin bila praktikan sudah presensi', async () => {
    siapkan({ 'attendance/s1_p3': { userId: 'p3', attendanceStatus: 'present_late' } });

    await expect(
      tinjauIzin({ id: 'izin-1', keputusan: 'approved', catatan: '', reviewerId: 'a1' })
    ).rejects.toMatchObject({ code: 'izin/sudah-presensi' });
    expect(ditulis).toHaveLength(0);
    expect(pesanGalatIzin({ code: 'izin/sudah-presensi' })).toBe(
      'Praktikan sudah presensi di sesi ini, jadi izin tidak bisa diterima.'
    );
  });

  it('menolak izin yang sudah ditinjau', async () => {
    siapkan({
      'permissionRequests/izin-1': { sessionId: 's1', userId: 'p3', userName: 'Citra', reason: 'x', status: 'approved' },
    });

    await expect(
      tinjauIzin({ id: 'izin-1', keputusan: 'approved', catatan: '', reviewerId: 'a1' })
    ).rejects.toMatchObject({ code: 'izin/sudah-ditinjau' });
    expect(ditulis).toHaveLength(0);
  });

  it('menolak izin yang tidak ada', async () => {
    siapkan({ 'permissionRequests/izin-1': undefined });

    await expect(
      tinjauIzin({ id: 'izin-1', keputusan: 'rejected', catatan: '', reviewerId: 'a1' })
    ).rejects.toMatchObject({ code: 'izin/tidak-ada' });
  });
});
