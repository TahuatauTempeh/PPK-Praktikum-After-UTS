import type { DocumentData, DocumentSnapshot } from 'firebase/firestore';
import { Timestamp, collection, doc, getDocs, serverTimestamp, writeBatch } from 'firebase/firestore';

import { logActionInBatch } from '@/lib/firebase/audit';

import { ajukanIzin, pesanGalatIzin, toPermissionRequest } from './permission-service';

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
    serverTimestamp: jest.fn(),
    where: jest.fn(),
    writeBatch: jest.fn(),
  };
});

jest.mock('@/lib/firebase/audit', () => ({
  logActionInBatch: jest.fn(),
}));

jest.mock('@/lib/firebase/firestore', () => ({
  getDb: jest.fn(() => ({})),
  COLLECTIONS: { permissionRequests: 'permissionRequests' },
}));

jest.mock('@/lib/firebase/errors', () => ({
  mapFirebaseError: jest.fn(() => ({ code: 'unknown', message: 'Pesan Firebase.' })),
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
});
