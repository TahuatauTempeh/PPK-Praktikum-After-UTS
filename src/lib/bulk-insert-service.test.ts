import { writeBatch } from 'firebase/firestore';

import { buildUserIndex, type StagingRow } from '@/lib/bulk-staging';
import { logActionInBatch } from '@/lib/firebase/audit';
import { createLaboratory } from '@/lib/laboratory-service';
import type { UserProfile } from '@/types';

import { saveBulkLabs, saveBulkMembers } from './bulk-insert-service';

jest.mock('firebase/firestore', () => ({
  collection: jest.fn(),
  doc: jest.fn((_db: unknown, collectionName: string, id: string) => ({ collectionName, id })),
  getDocs: jest.fn(),
  query: jest.fn(),
  serverTimestamp: jest.fn(() => 'SERVER_TS'),
  where: jest.fn(),
  writeBatch: jest.fn(),
}));

jest.mock('@/lib/firebase/auth', () => ({
  getFirebaseAuth: jest.fn(() => ({ currentUser: { uid: 'aslab-1' } })),
}));

jest.mock('@/lib/firebase/firestore', () => ({
  getDb: jest.fn(() => ({})),
  COLLECTIONS: { labMemberships: 'labMemberships', laboratories: 'laboratories', users: 'users' },
}));

jest.mock('@/lib/firebase/audit', () => ({
  logActionInBatch: jest.fn(),
}));

jest.mock('@/lib/laboratory-service', () => ({
  createLaboratory: jest.fn(),
}));

const writeBatchMock = jest.mocked(writeBatch);
const logActionInBatchMock = jest.mocked(logActionInBatch);
const createLaboratoryMock = jest.mocked(createLaboratory);

const batch = {
  set: jest.fn(),
  commit: jest.fn().mockResolvedValue(undefined),
};

function makeUser(overrides: Partial<UserProfile>): UserProfile {
  return {
    id: 'u1',
    name: 'User',
    nim: '001',
    email: 'user@test.local',
    role: 'praktikan',
    isAdmin: false,
    createdAt: null,
    updatedAt: null,
    ...overrides,
  };
}

describe('bulk-insert-service', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    writeBatchMock.mockReturnValue(batch as never);
  });

  it('saveBulkLabs hanya menyimpan baris accepted dan mengisolasi kegagalan per baris', async () => {
    createLaboratoryMock
      .mockResolvedValueOnce({} as never)
      .mockRejectedValueOnce(new Error('Kode duplikat'));

    const rows: StagingRow[] = [
      {
        rowIndex: 1,
        decision: 'accepted',
        missingFields: [],
        validationErrors: [],
        data: {
          code: 'LAB-1',
          name: 'Lab 1',
          building: 'Gedung A',
          floor: '1',
          room: 'A101',
          latitude: '-7.05',
          longitude: '110.43',
          radiusMeters: '100',
          gracePeriodMinutes: '',
          lateFineAmount: '',
        },
      },
      {
        rowIndex: 2,
        decision: 'denied',
        missingFields: [],
        validationErrors: [],
        data: {
          code: 'LAB-SKIP',
          name: 'Dilewati',
          building: 'Gedung A',
          floor: '1',
          room: 'A102',
          latitude: '-7.05',
          longitude: '110.43',
          radiusMeters: '100',
          gracePeriodMinutes: '',
          lateFineAmount: '',
        },
      },
      {
        rowIndex: 3,
        decision: 'accepted',
        missingFields: [],
        validationErrors: [],
        data: {
          code: 'LAB-2',
          name: 'Lab 2',
          building: 'Gedung A',
          floor: '2',
          room: 'A202',
          latitude: '-7.05',
          longitude: '110.43',
          radiusMeters: '120',
          gracePeriodMinutes: '10',
          lateFineAmount: '15000',
        },
      },
    ];

    const summary = await saveBulkLabs('c-if201', rows);

    expect(createLaboratoryMock).toHaveBeenCalledTimes(2);
    expect(summary).toEqual({
      succeeded: 1,
      failed: 1,
      results: [
        { rowIndex: 1, ok: true },
        { rowIndex: 3, ok: false, message: 'Kode duplikat' },
      ],
    });
  });

  it('saveBulkMembers memvalidasi peran dan menyimpan keanggotaan + audit log', async () => {
    const index = buildUserIndex([
      makeUser({ id: 'p1', name: 'Praktikan Satu', nim: '001', email: 'p1@test.local', role: 'praktikan' }),
      makeUser({ id: 'a1', name: 'Asprak Satu', nim: 'A01', email: 'a1@test.local', role: 'asprak' }),
    ]);

    const rows: StagingRow[] = [
      {
        rowIndex: 1,
        decision: 'accepted',
        missingFields: [],
        validationErrors: [],
        data: { nim: 'A01', name: 'Asprak Satu', email: 'a1@test.local' },
      },
      {
        rowIndex: 2,
        decision: 'accepted',
        missingFields: [],
        validationErrors: [],
        data: { nim: '001', name: 'Salah Peran', email: 'p1@test.local' },
      },
      {
        rowIndex: 3,
        decision: 'accepted',
        missingFields: [],
        validationErrors: [],
        data: { nim: '999', name: 'Tidak Ada', email: 'none@test.local' },
      },
    ];

    const summary = await saveBulkMembers(
      'asprak',
      { id: 'lab-a', courseId: 'c-if201' },
      rows,
      index
    );

    expect(summary).toEqual({
      succeeded: 1,
      failed: 2,
      results: [
        { rowIndex: 1, ok: true },
        { rowIndex: 2, ok: false, message: 'Akun ini bukan asprak.' },
        { rowIndex: 3, ok: false, message: 'Akun tidak ditemukan.' },
      ],
    });
    expect(batch.set).toHaveBeenCalledWith(
      { collectionName: 'labMemberships', id: 'lab-a_a1' },
      expect.objectContaining({
        id: 'lab-a_a1',
        laboratoryId: 'lab-a',
        courseId: 'c-if201',
        userId: 'a1',
        memberRole: 'asprak',
        isActive: true,
      })
    );
    expect(logActionInBatchMock).toHaveBeenCalledWith(
      batch,
      'ASSIGN',
      'labMemberships',
      'lab-a_a1',
      null,
      expect.objectContaining({ userId: 'a1', memberRole: 'asprak' })
    );
  });
});
