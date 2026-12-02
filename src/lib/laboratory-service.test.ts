import type { DocumentData, DocumentSnapshot } from 'firebase/firestore';
import { doc, getDoc, writeBatch } from 'firebase/firestore';

import { logActionInBatch } from '@/lib/firebase/audit';

import {
  createLaboratory,
  setLaboratoryActive,
  toLaboratory,
  updateLaboratory,
} from './laboratory-service';

jest.mock('firebase/firestore', () => ({
  collection: jest.fn((_db: unknown, name: string) => ({ collectionName: name })),
  doc: jest.fn((colOrDb: unknown, idOrCol?: string, maybeId?: string) => {
    if (typeof maybeId === 'string') return { collectionName: idOrCol, id: maybeId };
    if (typeof idOrCol === 'string') {
      const col = colOrDb as { collectionName?: string };
      return { collectionName: col.collectionName ?? 'unknown', id: idOrCol };
    }
    const col = colOrDb as { collectionName?: string };
    return { collectionName: col.collectionName ?? 'laboratories', id: 'lab-generated' };
  }),
  getDoc: jest.fn(),
  getDocs: jest.fn(),
  onSnapshot: jest.fn(),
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
  COLLECTIONS: {
    laboratories: 'laboratories',
    labMemberships: 'labMemberships',
    users: 'users',
  },
}));

jest.mock('@/lib/firebase/audit', () => ({
  logActionInBatch: jest.fn(),
}));

const getDocMock = jest.mocked(getDoc);
const writeBatchMock = jest.mocked(writeBatch);
const logActionInBatchMock = jest.mocked(logActionInBatch);
const docMock = jest.mocked(doc);

const batch = {
  set: jest.fn(),
  update: jest.fn(),
  delete: jest.fn(),
  commit: jest.fn().mockResolvedValue(undefined),
};

function snapshot(id: string, data: Record<string, unknown> | null): DocumentSnapshot<DocumentData> {
  return {
    id,
    exists: () => data !== null,
    data: () => data ?? undefined,
  } as unknown as DocumentSnapshot<DocumentData>;
}

const VALID_INPUT = {
  name: 'Lab A201',
  code: 'LAB-A',
  building: 'Gedung A',
  floor: '2',
  room: 'A201',
  latitude: -7.0519,
  longitude: 110.4383,
  radiusMeters: 100,
  description: 'Lab komputer',
  courseId: 'c-if201',
  gracePeriodMinutes: 10,
  lateFineAmount: 15000,
};

describe('laboratory-service', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    writeBatchMock.mockReturnValue(batch as never);
    docMock.mockImplementation((colOrDb: unknown, idOrCol?: string, maybeId?: string) => {
      if (typeof maybeId === 'string') return { collectionName: idOrCol, id: maybeId } as never;
      if (typeof idOrCol === 'string') {
        const col = colOrDb as { collectionName?: string };
        return { collectionName: col.collectionName ?? 'unknown', id: idOrCol } as never;
      }
      return { collectionName: 'laboratories', id: 'lab-new' } as never;
    });
  });

  it('toLaboratory mengisi default kebijakan lab dan menormalkan aslabIds', () => {
    const lab = toLaboratory(
      snapshot('lab-1', {
        name: 'Lab Lama',
        code: 'L1',
        building: 'Gedung B',
        room: 'B101',
        latitude: -7.05,
        longitude: 110.43,
        radiusMeters: 80,
        aslabIds: ['aslab-1', 123, 'aslab-2'],
      })
    );

    expect(lab.gracePeriodMinutes).toBe(15);
    expect(lab.lateFineAmount).toBe(10000);
    expect(lab.aslabIds).toEqual(['aslab-1', 'aslab-2']);
    expect(lab.isActive).toBe(true);
  });

  it('createLaboratory membuat lab, keanggotaan pembuat, dan audit log dalam satu batch', async () => {
    getDocMock
      .mockResolvedValueOnce(
        snapshot('aslab-1', {
          name: 'Rina Aslab',
          nim: 'L01',
          email: 'rina@test.local',
        })
      )
      .mockResolvedValueOnce(
        snapshot('lab-new', {
          ...VALID_INPUT,
          aslabIds: ['aslab-1'],
          isActive: true,
          createdAt: 'SERVER_TS',
          updatedAt: 'SERVER_TS',
          updatedBy: 'aslab-1',
        })
      );

    const created = await createLaboratory(VALID_INPUT);

    expect(created.id).toBe('lab-new');
    expect(created.aslabIds).toEqual(['aslab-1']);
    expect(batch.set).toHaveBeenCalledTimes(2);
    expect(batch.set).toHaveBeenNthCalledWith(
      1,
      { collectionName: 'laboratories', id: 'lab-new' },
      expect.objectContaining({
        courseId: 'c-if201',
        aslabIds: ['aslab-1'],
        gracePeriodMinutes: 10,
        lateFineAmount: 15000,
        isActive: true,
        updatedBy: 'aslab-1',
      })
    );
    expect(batch.set).toHaveBeenNthCalledWith(
      2,
      { collectionName: 'labMemberships', id: 'lab-new_aslab-1' },
      expect.objectContaining({
        id: 'lab-new_aslab-1',
        laboratoryId: 'lab-new',
        courseId: 'c-if201',
        userId: 'aslab-1',
        userName: 'Rina Aslab',
        memberRole: 'aslab',
        isActive: true,
        assignedBy: 'aslab-1',
      })
    );
    expect(logActionInBatchMock).toHaveBeenCalledWith(
      batch,
      'CREATE',
      'laboratories',
      'lab-new',
      null,
      expect.objectContaining({ aslabIds: ['aslab-1'], isActive: true })
    );
    expect(logActionInBatchMock).toHaveBeenCalledWith(
      batch,
      'ASSIGN',
      'labMemberships',
      'lab-new_aslab-1',
      null,
      expect.objectContaining({ memberRole: 'aslab', userId: 'aslab-1' })
    );
    expect(batch.commit).toHaveBeenCalledTimes(1);
  });

  it('updateLaboratory memperbarui kebijakan lab dan menulis audit UPDATE', async () => {
    getDocMock.mockResolvedValueOnce(
      snapshot('lab-1', {
        ...VALID_INPUT,
        aslabIds: ['aslab-1'],
        isActive: true,
        updatedBy: 'aslab-1',
      })
    );

    const updated = await updateLaboratory('lab-1', {
      radiusMeters: 150,
      gracePeriodMinutes: 20,
      lateFineAmount: 25000,
    });

    expect(updated.radiusMeters).toBe(150);
    expect(updated.gracePeriodMinutes).toBe(20);
    expect(updated.lateFineAmount).toBe(25000);
    expect(batch.update).toHaveBeenCalledWith(
      { collectionName: 'laboratories', id: 'lab-1' },
      expect.objectContaining({
        radiusMeters: 150,
        gracePeriodMinutes: 20,
        lateFineAmount: 25000,
        updatedBy: 'aslab-1',
      })
    );
    expect(logActionInBatchMock).toHaveBeenCalledWith(
      batch,
      'UPDATE',
      'laboratories',
      'lab-1',
      expect.objectContaining({ radiusMeters: 100 }),
      expect.objectContaining({ radiusMeters: 150, gracePeriodMinutes: 20 })
    );
  });

  it('setLaboratoryActive menonaktifkan lab (soft delete) tanpa menghapus permanen', async () => {
    getDocMock.mockResolvedValueOnce(
      snapshot('lab-1', { ...VALID_INPUT, isActive: true, updatedBy: 'aslab-1' })
    );

    await setLaboratoryActive('lab-1', false);

    expect(batch.update).toHaveBeenCalledWith(
      { collectionName: 'laboratories', id: 'lab-1' },
      expect.objectContaining({ isActive: false, updatedBy: 'aslab-1' })
    );
    expect(batch.delete).not.toHaveBeenCalled();
    expect(logActionInBatchMock).toHaveBeenCalledWith(
      batch,
      'DEACTIVATE',
      'laboratories',
      'lab-1',
      { isActive: true },
      { isActive: false }
    );
  });
});
