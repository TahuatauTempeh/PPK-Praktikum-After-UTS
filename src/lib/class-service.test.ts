import type { DocumentData, DocumentSnapshot } from 'firebase/firestore';
import { getDoc, writeBatch } from 'firebase/firestore';

import { logActionInBatch } from '@/lib/firebase/audit';

import { createClass, deleteClass, updateClass } from './class-service';

jest.mock('firebase/firestore', () => ({
  collection: jest.fn((_db: unknown, name: string) => ({ collectionName: name })),
  doc: jest.fn((colOrDb: unknown, idOrCol?: string, maybeId?: string) => {
    if (typeof maybeId === 'string') return { collectionName: idOrCol, id: maybeId };
    if (typeof idOrCol === 'string') {
      const col = colOrDb as { collectionName?: string };
      return { collectionName: col.collectionName ?? 'unknown', id: idOrCol };
    }
    const col = colOrDb as { collectionName?: string };
    return { collectionName: col.collectionName ?? 'classes', id: 'class-generated' };
  }),
  getDoc: jest.fn(),
  getDocs: jest.fn(),
  onSnapshot: jest.fn(),
  query: jest.fn(),
  serverTimestamp: jest.fn(() => 'SERVER_TS'),
  where: jest.fn(),
  writeBatch: jest.fn(),
}));

jest.mock('@/lib/firebase/firestore', () => ({
  getDb: jest.fn(() => ({})),
  COLLECTIONS: { classes: 'classes' },
}));

jest.mock('@/lib/firebase/audit', () => ({
  logActionInBatch: jest.fn(),
}));

const getDocMock = jest.mocked(getDoc);
const writeBatchMock = jest.mocked(writeBatch);
const logActionInBatchMock = jest.mocked(logActionInBatch);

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

describe('class-service (courseId opsional)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    writeBatchMock.mockReturnValue(batch as never);
  });

  it('createClass menyimpan courseId yang sudah di-trim dan mencatat audit log', async () => {
    getDocMock.mockResolvedValueOnce(
      snapshot('class-generated', {
        name: 'Dasar Pemrograman A',
        description: 'Kelas pagi',
        assistantId: 'asprak-1',
        courseId: 'c-if101',
      })
    );

    const created = await createClass({
      name: ' Dasar Pemrograman A ',
      description: ' Kelas pagi ',
      assistantId: 'asprak-1',
      courseId: ' c-if101 ',
    });

    expect(batch.set).toHaveBeenCalledWith(
      { collectionName: 'classes', id: 'class-generated' },
      expect.objectContaining({
        name: 'Dasar Pemrograman A',
        description: 'Kelas pagi',
        assistantId: 'asprak-1',
        courseId: 'c-if101',
        createdAt: 'SERVER_TS',
      })
    );
    expect(logActionInBatchMock).toHaveBeenCalledWith(
      batch,
      'CREATE',
      'classes',
      'class-generated',
      null,
      {
        name: 'Dasar Pemrograman A',
        description: 'Kelas pagi',
        assistantId: 'asprak-1',
        courseId: 'c-if101',
      }
    );
    expect(created.courseId).toBe('c-if101');
  });

  it('createClass tetap bekerja tanpa courseId (kompatibel Sprint 2)', async () => {
    getDocMock.mockResolvedValueOnce(snapshot('class-generated', null));

    const created = await createClass({
      name: 'IF-3A',
      description: '',
      assistantId: 'asprak-1',
    });

    expect(batch.set).toHaveBeenCalledWith(
      { collectionName: 'classes', id: 'class-generated' },
      expect.objectContaining({ name: 'IF-3A', courseId: '' })
    );
    expect(created.courseId).toBe('');
  });

  it('updateClass memperbarui courseId tanpa merusak field lain dan mencatat audit log', async () => {
    getDocMock.mockResolvedValueOnce(
      snapshot('cls-1', {
        name: 'Dasar Pemrograman A',
        description: 'Kelas pagi',
        assistantId: 'asprak-1',
        courseId: '',
      })
    );

    const updated = await updateClass('cls-1', { courseId: 'c-if101' });

    expect(batch.update).toHaveBeenCalledWith(
      { collectionName: 'classes', id: 'cls-1' },
      {
        name: 'Dasar Pemrograman A',
        description: 'Kelas pagi',
        courseId: 'c-if101',
      }
    );
    expect(logActionInBatchMock).toHaveBeenCalledWith(
      batch,
      'UPDATE',
      'classes',
      'cls-1',
      { name: 'Dasar Pemrograman A', description: 'Kelas pagi', courseId: '' },
      { name: 'Dasar Pemrograman A', description: 'Kelas pagi', courseId: 'c-if101' }
    );
    expect(updated.courseId).toBe('c-if101');
  });

  it('deleteClass menyertakan courseId di snapshot audit before', async () => {
    getDocMock.mockResolvedValueOnce(
      snapshot('cls-1', {
        name: 'Dasar Pemrograman A',
        description: '',
        assistantId: 'asprak-1',
        courseId: 'c-if101',
      })
    );

    await deleteClass('cls-1');

    expect(batch.delete).toHaveBeenCalledWith({ collectionName: 'classes', id: 'cls-1' });
    expect(logActionInBatchMock).toHaveBeenCalledWith(
      batch,
      'DELETE',
      'classes',
      'cls-1',
      {
        name: 'Dasar Pemrograman A',
        description: '',
        assistantId: 'asprak-1',
        courseId: 'c-if101',
      },
      null
    );
  });
});
