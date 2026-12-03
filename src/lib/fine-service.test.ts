import { Timestamp, onSnapshot, where, type DocumentData, type DocumentSnapshot } from 'firebase/firestore';

import { buildFineDoc, fineIdFor, formatRupiah, listenMyFines, toFine } from './fine-service';

jest.mock('firebase/firestore', () => {
  class FakeTimestamp {
    nilai: number;
    constructor(nilai: number) {
      this.nilai = nilai;
    }
    toMillis() {
      return this.nilai;
    }
  }
  return {
    Timestamp: FakeTimestamp,
    collection: jest.fn((_db: unknown, nama: string) => ({ nama })),
    doc: jest.fn((_db: unknown, nama: string, id: string) => ({ path: `${nama}/${id}` })),
    getDoc: jest.fn(),
    onSnapshot: jest.fn(),
    query: jest.fn((...args: unknown[]) => args),
    where: jest.fn((...args: unknown[]) => args),
  };
});
jest.mock('@/lib/firebase/firestore', () => ({
  getDb: jest.fn(() => ({})),
  COLLECTIONS: { fines: 'fines' },
}));

function snap(id: string, data: Record<string, unknown>) {
  return { id, exists: () => true, data: () => data } as unknown as DocumentSnapshot<DocumentData>;
}

const DATA = {
  sessionId: 's1',
  userId: 'u2',
  userName: 'Bunga',
  userNim: '2406001',
  sessionTitle: 'Basis Data: Normalisasi',
  sessionDate: '2026-12-01',
  classId: 'c1',
  laboratoryId: 'lab-a',
  lateMinutes: 7,
  amount: 10_000,
};

describe('fineIdFor', () => {
  it('sama dengan ID presensi sehingga satu tagihan per kejadian', () => {
    expect(fineIdFor('s1', 'u2')).toBe('s1_u2');
  });
});

describe('buildFineDoc', () => {
  it('menghubungkan tagihan ke praktikan, sesi, dan presensi', () => {
    const dokumen = buildFineDoc(DATA, 'SERVER_TS');
    expect(dokumen).toEqual({
      ...DATA,
      attendanceId: 's1_u2',
      reason: 'late',
      status: 'unpaid',
      latestOrderId: null,
      paidAt: null,
      createdAt: 'SERVER_TS',
      updatedAt: 'SERVER_TS',
    });
  });

  it('nominal tetap tidak bergantung pada lama terlambat', () => {
    const sebentar = buildFineDoc({ ...DATA, lateMinutes: 5 }, 'T');
    const lama = buildFineDoc({ ...DATA, lateMinutes: 30 }, 'T');
    expect(sebentar.amount).toBe(lama.amount);
  });
});

describe('toFine', () => {
  it('membaca dokumen lengkap', () => {
    const dibuat = new Timestamp(100, 0);
    const fine = toFine(snap('s1_u2', { ...buildFineDoc(DATA, dibuat), status: 'pending', latestOrderId: 'FINE-1' }));
    expect(fine).toMatchObject({ id: 's1_u2', amount: 10_000, status: 'pending', latestOrderId: 'FINE-1' });
    expect(fine.createdAt).toBe(dibuat);
  });

  it('status asing dibaca belum dibayar dan field kosong diisi aman', () => {
    const fine = toFine(snap('s9_u9', { status: 'lunas' }));
    expect(fine).toMatchObject({ status: 'unpaid', amount: 0, attendanceId: 's9_u9' });
    expect(fine.createdAt).toBeInstanceOf(Date);
  });
});

describe('listenMyFines', () => {
  it('query per userId dan mengurutkan terbaru dulu', () => {
    const onData = jest.fn();
    jest.mocked(onSnapshot).mockImplementation(((_q: unknown, next: (hasil: unknown) => void) => {
      next({
        docs: [
          snap('lama', { ...DATA, createdAt: new Timestamp(1, 0) }),
          snap('baru', { ...DATA, createdAt: new Timestamp(5, 0) }),
        ],
      });
      return () => undefined;
    }) as never);

    listenMyFines('u2', onData, jest.fn());

    expect(where).toHaveBeenCalledWith('userId', '==', 'u2');
    expect(onData.mock.calls[0][0].map((f: { id: string }) => f.id)).toEqual(['baru', 'lama']);
  });
});

describe('formatRupiah', () => {
  it.each([
    [10_000, 'Rp10.000'],
    [1_000, 'Rp1.000'],
    [500_000, 'Rp500.000'],
    [1_250_000, 'Rp1.250.000'],
    [0, 'Rp0'],
  ])('%d menjadi %s', (nominal, teks) => {
    expect(formatRupiah(nominal)).toBe(teks);
  });
});
