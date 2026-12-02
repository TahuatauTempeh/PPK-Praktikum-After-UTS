import { arrayRemove, arrayUnion, getDocs, writeBatch } from 'firebase/firestore';

import { logActionInBatch } from '@/lib/firebase/audit';

import { transferMembers } from './transfer-service';

jest.mock('firebase/firestore', () => ({
  arrayRemove: jest.fn((value: string) => ({ __op: 'arrayRemove', value })),
  arrayUnion: jest.fn((value: string) => ({ __op: 'arrayUnion', value })),
  collection: jest.fn((_db: unknown, name: string) => ({ collectionName: name })),
  doc: jest.fn((_db: unknown, collectionName: string, id: string) => ({ collectionName, id })),
  getDocs: jest.fn(),
  query: jest.fn(),
  serverTimestamp: jest.fn(() => 'SERVER_TS'),
  where: jest.fn(),
  writeBatch: jest.fn(),
}));

jest.mock('@/lib/firebase/auth', () => ({
  getFirebaseAuth: jest.fn(() => ({ currentUser: { uid: 'aslab-actor' } })),
}));

jest.mock('@/lib/firebase/firestore', () => ({
  getDb: jest.fn(() => ({})),
  COLLECTIONS: {
    labMemberships: 'labMemberships',
    laboratories: 'laboratories',
  },
}));

jest.mock('@/lib/firebase/audit', () => ({
  logActionInBatch: jest.fn(),
}));

const getDocsMock = jest.mocked(getDocs);
const writeBatchMock = jest.mocked(writeBatch);
const logActionInBatchMock = jest.mocked(logActionInBatch);

const batch = {
  set: jest.fn(),
  update: jest.fn(),
  commit: jest.fn(),
};

function makeDocs(items: { id: string; data: Record<string, unknown> }[]) {
  return {
    docs: items.map(item => ({ id: item.id, data: () => item.data })),
  };
}

describe('transferMembers', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    batch.commit.mockResolvedValue(undefined);
    writeBatchMock.mockReturnValue(batch as never);
  });

  it('memindahkan praktikan antar-lab tanpa mengubah dokumen laboratories atau sessions', async () => {
    getDocsMock
      .mockResolvedValueOnce(makeDocs([]) as never)
      .mockResolvedValueOnce(makeDocs([{ id: 'lab-b_p1', data: { userId: 'p1', isActive: false } }]) as never);

    const summary = await transferMembers(
      { id: 'lab-a', courseId: 'c1' },
      { id: 'lab-b', courseId: 'c1' },
      [
        {
          userId: 'p1',
          userName: 'Praktikan Satu',
          userNim: '001',
          userEmail: 'p1@test.local',
          memberRole: 'praktikan',
          courseId: 'c1',
        },
      ]
    );

    expect(summary).toEqual({
      succeeded: 1,
      failed: 0,
      results: [{ userId: 'p1', userName: 'Praktikan Satu', ok: true }],
    });
    expect(batch.update).toHaveBeenCalledWith(
      { collectionName: 'labMemberships', id: 'lab-a_p1' },
      expect.objectContaining({ isActive: false, assignedBy: 'aslab-actor' })
    );
    expect(batch.update).toHaveBeenCalledWith(
      { collectionName: 'labMemberships', id: 'lab-b_p1' },
      expect.objectContaining({ laboratoryId: 'lab-b', isActive: true, memberRole: 'praktikan' })
    );
    expect(arrayRemove).not.toHaveBeenCalled();
    expect(arrayUnion).not.toHaveBeenCalled();
    expect(logActionInBatchMock).toHaveBeenCalledWith(
      batch,
      'TRANSFER',
      'labMemberships',
      'lab-b_p1',
      { laboratoryId: 'lab-a', isActive: true },
      expect.objectContaining({ laboratoryId: 'lab-b', userId: 'p1' })
    );
  });

  it('memindahkan aslab sekaligus memperbarui aslabIds lab asal dan tujuan beserta audit log', async () => {
    getDocsMock
      .mockResolvedValueOnce(
        makeDocs([{ id: 'lab-b_p-existing', data: { userId: 'p-existing', memberRole: 'praktikan', isActive: true } }]) as never
      )
      .mockResolvedValueOnce(makeDocs([]) as never);

    const summary = await transferMembers(
      { id: 'lab-a', courseId: 'c1' },
      { id: 'lab-b', courseId: 'c2' },
      [
        {
          userId: 'p-existing',
          userName: 'Sudah Ada',
          userNim: '009',
          userEmail: 'ada@test.local',
          memberRole: 'praktikan',
          courseId: 'c1',
        },
        {
          userId: 'aslab-2',
          userName: 'Aslab Dua',
          userNim: 'L02',
          userEmail: 'aslab2@test.local',
          memberRole: 'aslab',
          courseId: 'c1',
        },
      ]
    );

    expect(summary.succeeded).toBe(1);
    expect(summary.failed).toBe(1);
    expect(batch.set).toHaveBeenCalledWith(
      { collectionName: 'labMemberships', id: 'lab-b_aslab-2' },
      expect.objectContaining({ laboratoryId: 'lab-b', courseId: 'c2', memberRole: 'aslab', isActive: true })
    );
    expect(arrayRemove).toHaveBeenCalledWith('aslab-2');
    expect(arrayUnion).toHaveBeenCalledWith('aslab-2');
    expect(batch.update).toHaveBeenCalledWith(
      { collectionName: 'laboratories', id: 'lab-a' },
      expect.objectContaining({ updatedBy: 'aslab-actor' })
    );
    expect(batch.update).toHaveBeenCalledWith(
      { collectionName: 'laboratories', id: 'lab-b' },
      expect.objectContaining({ updatedBy: 'aslab-actor' })
    );
    expect(logActionInBatchMock).toHaveBeenCalledWith(
      batch,
      'UPDATE',
      'laboratories',
      'lab-a',
      { aslabIdMember: 'aslab-2' },
      { aslabIdMember: null }
    );
    expect(logActionInBatchMock).toHaveBeenCalledWith(
      batch,
      'UPDATE',
      'laboratories',
      'lab-b',
      { aslabIdMember: null },
      { aslabIdMember: 'aslab-2' }
    );
  });
});
