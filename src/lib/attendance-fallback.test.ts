import { getDoc, runTransaction } from 'firebase/firestore';

import { getEnrollmentsByUser } from '@/lib/enrollment-service';
import { notifyFineCreated } from '@/lib/payment-service';

import { submitAttendanceViaTransaction } from './attendance-fallback';

jest.mock('firebase/firestore', () => ({
  collection: jest.fn((_db: unknown, name: string) => ({ name })),
  doc: jest.fn((first: unknown, name?: string, id?: string) =>
    name ? { path: `${name}/${id}` } : { path: `${(first as { name: string }).name}/auto` }
  ),
  getDoc: jest.fn(),
  runTransaction: jest.fn(),
  serverTimestamp: jest.fn(() => 'SERVER_TS'),
}));
jest.mock('@/lib/firebase/firestore', () => ({
  getDb: jest.fn(() => ({})),
  COLLECTIONS: {
    attendance: 'attendance',
    auditLogs: 'auditLogs',
    fines: 'fines',
    laboratories: 'laboratories',
    sessions: 'sessions',
  },
}));
jest.mock('@/lib/enrollment-service', () => ({ getEnrollmentsByUser: jest.fn() }));
jest.mock('@/lib/payment-service', () => ({ notifyFineCreated: jest.fn() }));

type Data = Record<string, unknown>;

const LAB_A = { latitude: -7.0519, longitude: 110.4383 };
const PROFIL = { id: 'u1', name: 'Bunga Maharani', nim: '24060123' };
const POSISI = { ...LAB_A, accuracyMeters: 12, mocked: false, timestamp: 1 };

let db: Record<string, Data | undefined>;
let ditulis: { path: string; data: Data }[];

function siapkan(ubah: Record<string, Data | undefined> = {}) {
  db = {
    'sessions/s1': { status: 'open', classId: 'c1', laboratoryId: 'lab-a' },
    'laboratories/lab-a': { name: 'Lab A201', isActive: true, radiusMeters: 100, ...LAB_A },
    ...ubah,
  };
  ditulis = [];
  jest.mocked(runTransaction).mockImplementation((async (_db: unknown, fn: (tx: unknown) => Promise<unknown>) => {
    const pending: { path: string; data: Data }[] = [];
    const tx = {
      get: async (ref: { path: string }) => ({ exists: () => db[ref.path] !== undefined, data: () => db[ref.path] }),
      set: (ref: { path: string }, data: Data) => pending.push({ path: ref.path, data }),
    };
    const hasil = await fn(tx);
    ditulis.push(...pending);
    return hasil;
  }) as unknown as typeof runTransaction);
  jest.mocked(getDoc).mockImplementation((async (ref: { path: string }) => ({
    exists: () => db[ref.path] !== undefined,
    data: () => ({
      recordedAt: { toDate: () => new Date('2026-11-23T01:07:00.000Z') },
      ...(db[ref.path] ?? {}),
    }),
  })) as never);
}

/** Jam perangkat dibuat sama dengan recordedAt server di mock, supaya selisih jam server 0. */
const SEKARANG = new Date('2026-11-23T01:07:00.000Z').getTime();

function ts(iso: string) {
  return { toDate: () => new Date(iso) };
}

beforeEach(() => {
  jest.spyOn(Date, 'now').mockReturnValue(SEKARANG);
  jest.mocked(notifyFineCreated).mockReset().mockResolvedValue(true);
  jest.mocked(getEnrollmentsByUser).mockResolvedValue([
    { id: 'c1_u1', classId: 'c1', userId: 'u1', userName: 'Bunga', enrolledAt: '' },
  ]);
});

describe('submitAttendanceViaTransaction', () => {
  it('mencatat presensi dengan bukti lokasi dan audit log dalam satu transaksi', async () => {
    siapkan();

    await expect(submitAttendanceViaTransaction('s1', POSISI, PROFIL)).resolves.toEqual({
      ok: true,
      recordedAt: '2026-11-23T01:07:00.000Z',
      distanceMeters: 0,
      radiusMeters: 100,
      attendanceStatus: 'present_on_time',
      lateMinutes: 0,
      fine: null,
    });

    expect(ditulis.map((w) => w.path)).toEqual(['attendance/s1_u1', 'auditLogs/auto']);
    expect(ditulis[0].data).toEqual({
      sessionId: 's1',
      userId: 'u1',
      userName: 'Bunga Maharani',
      userNim: '24060123',
      recordedAt: 'SERVER_TS',
      latitude: LAB_A.latitude,
      longitude: LAB_A.longitude,
      accuracyMeters: 12,
      distanceMeters: 0,
      radiusMeters: 100,
      laboratoryId: 'lab-a',
      locationVerifiedAt: 'SERVER_TS',
      mocked: false,
      source: 'location',
      // Sesi lama tanpa lateAfter selalu tepat waktu.
      attendanceStatus: 'present_on_time',
      lateMinutes: 0,
      gracePeriodMinutes: null,
      fineId: null,
    });
    expect(ditulis[1].data).toMatchObject({
      action: 'SUBMIT_ATTENDANCE',
      docId: 's1_u1',
      actorUid: 'u1',
      actorRole: 'praktikan',
      timestamp: 'SERVER_TS',
    });
  });

  it('presensi sebelum lateAfter tepat waktu dan tanpa tagihan', async () => {
    siapkan({
      'sessions/s1': {
        status: 'open', classId: 'c1', laboratoryId: 'lab-a', title: 'Normalisasi', date: '2026-11-23',
        gracePeriodMinutes: 10, lateFineAmount: 15_000, lateAfter: ts('2026-11-23T01:10:00.000Z'),
      },
    });

    await expect(submitAttendanceViaTransaction('s1', POSISI, PROFIL)).resolves.toMatchObject({
      ok: true,
      attendanceStatus: 'present_on_time',
      lateMinutes: 0,
      fine: null,
    });
    expect(ditulis.map((w) => w.path)).toEqual(['attendance/s1_u1', 'auditLogs/auto']);
    expect(ditulis[0].data).toMatchObject({ attendanceStatus: 'present_on_time', gracePeriodMinutes: 10, fineId: null });
    expect(notifyFineCreated).not.toHaveBeenCalled();
  });

  it('presensi setelah lateAfter terlambat dan membuat tepat satu tagihan nominal tetap', async () => {
    siapkan({
      'sessions/s1': {
        status: 'open', classId: 'c1', laboratoryId: 'lab-a', title: 'Normalisasi', date: '2026-11-23',
        gracePeriodMinutes: 10, lateFineAmount: 15_000, lateAfter: ts('2026-11-23T01:00:00.000Z'),
      },
    });

    await expect(submitAttendanceViaTransaction('s1', POSISI, PROFIL)).resolves.toMatchObject({
      ok: true,
      attendanceStatus: 'present_late',
      lateMinutes: 7,
      fine: { id: 's1_u1', amount: 15_000 },
    });
    expect(ditulis.map((w) => w.path)).toEqual([
      'attendance/s1_u1',
      'auditLogs/auto',
      'fines/s1_u1',
      'auditLogs/auto',
    ]);
    expect(ditulis[0].data).toMatchObject({ attendanceStatus: 'present_late', lateMinutes: 7, fineId: 's1_u1' });
    expect(ditulis[2].data).toEqual({
      userId: 'u1',
      userName: 'Bunga Maharani',
      userNim: '24060123',
      sessionId: 's1',
      sessionTitle: 'Normalisasi',
      sessionDate: '2026-11-23',
      classId: 'c1',
      laboratoryId: 'lab-a',
      attendanceId: 's1_u1',
      reason: 'late',
      lateMinutes: 7,
      amount: 15_000,
      status: 'unpaid',
      latestOrderId: null,
      paidAt: null,
      createdAt: 'SERVER_TS',
      updatedAt: 'SERVER_TS',
    });
    expect(ditulis[3].data).toMatchObject({ action: 'CREATE_FINE', docId: 's1_u1', actorUid: 'u1' });
    expect(notifyFineCreated).toHaveBeenCalledTimes(1);
    expect(notifyFineCreated).toHaveBeenCalledWith('s1_u1');
  });

  it('presensi terlambat tetap sukses bila notifikasi tagihan gagal dikirim', async () => {
    siapkan({
      'sessions/s1': {
        status: 'open', classId: 'c1', laboratoryId: 'lab-a', title: 'Normalisasi', date: '2026-11-23',
        gracePeriodMinutes: 10, lateFineAmount: 15_000, lateAfter: ts('2026-11-23T01:00:00.000Z'),
      },
    });
    jest.mocked(notifyFineCreated).mockRejectedValueOnce(new Error('offline'));

    await expect(submitAttendanceViaTransaction('s1', POSISI, PROFIL)).resolves.toMatchObject({
      ok: true,
      attendanceStatus: 'present_late',
      fine: { id: 's1_u1', amount: 15_000 },
    });
    expect(notifyFineCreated).toHaveBeenCalledTimes(1);
  });

  it('tidak mengirim notifikasi tagihan bila transaksi gagal', async () => {
    siapkan({
      'sessions/s1': {
        status: 'open', classId: 'c1', laboratoryId: 'lab-a', title: 'Normalisasi', date: '2026-11-23',
        gracePeriodMinutes: 10, lateFineAmount: 15_000, lateAfter: ts('2026-11-23T01:00:00.000Z'),
      },
    });
    jest.mocked(runTransaction).mockRejectedValueOnce({ code: 'unavailable' });

    await expect(submitAttendanceViaTransaction('s1', POSISI, PROFIL)).resolves.toMatchObject({ ok: false });
    expect(notifyFineCreated).not.toHaveBeenCalled();
  });

  it('mengulang sekali dengan status sebaliknya bila rules menolak tepat di garis batas', async () => {
    siapkan({
      'sessions/s1': {
        status: 'open', classId: 'c1', laboratoryId: 'lab-a', title: 'Normalisasi', date: '2026-11-23',
        gracePeriodMinutes: 10, lateFineAmount: 10_000, lateAfter: ts('2026-11-23T01:06:30.000Z'),
      },
    });
    const normal = jest.mocked(runTransaction).getMockImplementation()!;
    jest.mocked(runTransaction).mockImplementationOnce((async (dbArg: never, fn: never) => {
      await normal(dbArg, fn);
      ditulis = [];
      throw Object.assign(new Error('denied'), { code: 'permission-denied' });
    }) as never);

    await expect(submitAttendanceViaTransaction('s1', POSISI, PROFIL)).resolves.toMatchObject({
      ok: true,
      attendanceStatus: 'present_on_time',
      fine: null,
    });
    expect(runTransaction).toHaveBeenCalledTimes(2);
    expect(ditulis.map((w) => w.path)).toEqual(['attendance/s1_u1', 'auditLogs/auto']);
  });

  it('tidak mengulang bila penolakan rules jauh dari garis batas', async () => {
    siapkan({
      'sessions/s1': {
        status: 'open', classId: 'c1', laboratoryId: 'lab-a', title: 'Normalisasi', date: '2026-11-23',
        gracePeriodMinutes: 10, lateFineAmount: 10_000, lateAfter: ts('2026-11-23T00:30:00.000Z'),
      },
    });
    const normal = jest.mocked(runTransaction).getMockImplementation()!;
    jest.mocked(runTransaction).mockImplementationOnce((async (dbArg: never, fn: never) => {
      await normal(dbArg, fn);
      ditulis = [];
      throw Object.assign(new Error('denied'), { code: 'permission-denied' });
    }) as never);

    await expect(submitAttendanceViaTransaction('s1', POSISI, PROFIL)).resolves.toMatchObject({ ok: false });
    expect(runTransaction).toHaveBeenCalledTimes(1);
  });

  it('tetap mencatat saat rules menolak get dokumen presensi yang belum ada', async () => {
    siapkan();
    jest.mocked(getDoc).mockRejectedValueOnce({ code: 'permission-denied' });

    await expect(submitAttendanceViaTransaction('s1', POSISI, PROFIL)).resolves.toMatchObject({
      ok: true,
      recordedAt: '2026-11-23T01:07:00.000Z',
    });
    expect(ditulis.map((w) => w.path)).toEqual(['attendance/s1_u1', 'auditLogs/auto']);
  });

  it.each<[string, Record<string, Data | undefined>, string]>([
    ['sesi tidak ada', { 'sessions/s1': undefined }, 'SESSION_NOT_FOUND'],
    ['sesi ditutup', { 'sessions/s1': { status: 'closed', classId: 'c1', laboratoryId: 'lab-a' } }, 'SESSION_NOT_OPEN'],
    ['sesi tanpa lab', { 'sessions/s1': { status: 'open', classId: 'c1', laboratoryId: '' } }, 'LAB_NOT_SET'],
    [
      'lab nonaktif',
      { 'laboratories/lab-a': { name: 'Lab A201', isActive: false, radiusMeters: 100, ...LAB_A } },
      'LAB_INACTIVE',
    ],
    ['sudah presensi', { 'attendance/s1_u1': { userId: 'u1' } }, 'ALREADY_PRESENT'],
  ])('menolak %s tanpa menulis apa pun', async (_, ubah, code) => {
    siapkan(ubah);
    await expect(submitAttendanceViaTransaction('s1', POSISI, PROFIL)).resolves.toMatchObject({ ok: false, code });
    expect(ditulis).toHaveLength(0);
  });

  it('menolak praktikan yang tidak terdaftar di kelas sesi', async () => {
    siapkan();
    jest.mocked(getEnrollmentsByUser).mockResolvedValue([]);

    await expect(submitAttendanceViaTransaction('s1', POSISI, PROFIL)).resolves.toMatchObject({
      ok: false,
      code: 'NOT_ENROLLED',
      message: 'Kamu tidak terdaftar di sesi ini.',
    });
    expect(ditulis).toHaveLength(0);
  });

  it('menolak di luar area absen dengan pesan sederhana', async () => {
    siapkan();
    const hasil = await submitAttendanceViaTransaction('s1', { ...POSISI, latitude: -7.054 }, PROFIL);

    expect(hasil).toMatchObject({ ok: false, code: 'OUT_OF_RADIUS', radiusMeters: 100 });
    expect(hasil.ok ? '' : hasil.message).toBe('Kamu berada di luar area absen.');
    expect(ditulis).toHaveLength(0);
  });

  it('menolak akurasi rendah dan lokasi palsu', async () => {
    siapkan();
    await expect(
      submitAttendanceViaTransaction('s1', { ...POSISI, accuracyMeters: 150 }, PROFIL)
    ).resolves.toMatchObject({ code: 'LOCATION_INACCURATE' });
    await expect(submitAttendanceViaTransaction('s1', { ...POSISI, mocked: true }, PROFIL)).resolves.toMatchObject({
      code: 'MOCK_LOCATION',
    });
  });

  it('melaporkan masalah koneksi bila transaksi gagal', async () => {
    siapkan();
    jest.mocked(runTransaction).mockRejectedValueOnce({ code: 'unavailable' });

    await expect(submitAttendanceViaTransaction('s1', POSISI, PROFIL)).resolves.toEqual({
      ok: false,
      code: 'NETWORK',
      message: 'Koneksi bermasalah. Presensi tidak tercatat. Coba lagi.',
    });
  });

  it('menjelaskan penolakan rules tanpa menampilkan kode mentah', async () => {
    siapkan();
    jest.mocked(runTransaction).mockRejectedValueOnce({ code: 'permission-denied' });

    await expect(submitAttendanceViaTransaction('s1', POSISI, PROFIL)).resolves.toEqual({
      ok: false,
      code: 'UNKNOWN',
      message: 'Presensi ditolak server. Pastikan sesi masih dibuka, lalu periksa lokasi dan coba lagi.',
    });
  });

  it('tetap sukses memakai jam perangkat bila jam server gagal dibaca ulang', async () => {
    siapkan();
    jest.mocked(getDoc)
      .mockResolvedValueOnce({ exists: () => false, data: () => undefined } as never)
      .mockRejectedValueOnce(new Error('offline'));

    const hasil = await submitAttendanceViaTransaction('s1', POSISI, PROFIL);
    expect(hasil.ok).toBe(true);
    expect(ditulis).toHaveLength(2);
  });
});
