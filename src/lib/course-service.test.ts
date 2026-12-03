import type { DocumentData, DocumentSnapshot } from 'firebase/firestore';
import { getDoc, writeBatch } from 'firebase/firestore';

import { getFirebaseAuth } from '@/lib/firebase/auth';
import { logActionInBatch } from '@/lib/firebase/audit';

import { createCourse, setCourseActive, updateCourse } from './course-service';

jest.mock('firebase/firestore', () => ({
    collection: jest.fn((_db: unknown, name: string) => ({ collectionName: name })),
    doc: jest.fn((colOrDb: unknown, idOrCol?: string, maybeId?: string) => {
        if (typeof maybeId === 'string') return { collectionName: idOrCol, id: maybeId };
        if (typeof idOrCol === 'string') {
            const col = colOrDb as { collectionName?: string };
            return { collectionName: col.collectionName ?? 'unknown', id: idOrCol };
        }
        const col = colOrDb as { collectionName?: string };
        return { collectionName: col.collectionName ?? 'courses', id: 'course-generated' };
    }),
    getDoc: jest.fn(),
    onSnapshot: jest.fn(),
    serverTimestamp: jest.fn(() => 'SERVER_TS'),
    writeBatch: jest.fn(),
}));

jest.mock('@/lib/firebase/auth', () => ({
    getFirebaseAuth: jest.fn(() => ({ currentUser: { uid: 'adm-1' } })),
}));

jest.mock('@/lib/firebase/firestore', () => ({
    getDb: jest.fn(() => ({})),
    COLLECTIONS: { courses: 'courses' },
}));

jest.mock('@/lib/firebase/audit', () => ({
    logActionInBatch: jest.fn(),
}));

const getDocMock = jest.mocked(getDoc);
const writeBatchMock = jest.mocked(writeBatch);
const logActionInBatchMock = jest.mocked(logActionInBatch);
const getFirebaseAuthMock = jest.mocked(getFirebaseAuth);

const batch = {
    set: jest.fn(),
    update: jest.fn(),
    commit: jest.fn().mockResolvedValue(undefined),
};

function snapshot(id: string, data: Record<string, unknown> | null): DocumentSnapshot<DocumentData> {
    return {
        id,
        exists: () => data !== null,
        data: () => data ?? undefined,
    } as unknown as DocumentSnapshot<DocumentData>;
}

describe('course-service', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        writeBatchMock.mockReturnValue(batch as never);
        getFirebaseAuthMock.mockReturnValue({ currentUser: { uid: 'adm-1' } } as never);
    });

    it('createCourse menyimpan mata kuliah beserta aslabIds dan audit log dalam satu batch', async () => {
        getDocMock.mockResolvedValueOnce(
            snapshot('course-generated', {
                code: 'IF201',
                name: 'Basis Data',
                semester: '2026/2027-Ganjil',
                aslabIds: ['aslab-1', 'aslab-2'],
                isActive: true,
            })
        );

        const created = await createCourse({
            code: ' IF201 ',
            name: ' Basis Data ',
            semester: ' 2026/2027-Ganjil ',
            aslabIds: ['aslab-1', 'aslab-2', 'aslab-1'],
        });

        expect(batch.set).toHaveBeenCalledWith(
            { collectionName: 'courses', id: 'course-generated' },
            expect.objectContaining({
                code: 'IF201',
                name: 'Basis Data',
                semester: '2026/2027-Ganjil',
                aslabIds: ['aslab-1', 'aslab-2'],
                isActive: true,
                createdAt: 'SERVER_TS',
                updatedAt: 'SERVER_TS',
            })
        );
        expect(logActionInBatchMock).toHaveBeenCalledWith(
            batch,
            'CREATE',
            'courses',
            'course-generated',
            null,
            {
                code: 'IF201',
                name: 'Basis Data',
                semester: '2026/2027-Ganjil',
                aslabIds: ['aslab-1', 'aslab-2'],
                isActive: true,
            }
        );
        expect(batch.commit).toHaveBeenCalledTimes(1);
        expect(created).toMatchObject({ id: 'course-generated', code: 'IF201', aslabIds: ['aslab-1', 'aslab-2'] });
    });

    it('updateCourse memperbarui daftar aslabIds dan mencatat before/after ke audit log', async () => {
        getDocMock.mockResolvedValueOnce(
            snapshot('c-1', {
                code: 'IF201',
                name: 'Basis Data',
                semester: '2026/2027-Ganjil',
                aslabIds: ['aslab-1'],
                isActive: true,
            })
        );

        const updated = await updateCourse('c-1', { aslabIds: ['aslab-1', 'aslab-2'] });

        expect(batch.update).toHaveBeenCalledWith(
            { collectionName: 'courses', id: 'c-1' },
            expect.objectContaining({
                code: 'IF201',
                name: 'Basis Data',
                semester: '2026/2027-Ganjil',
                aslabIds: ['aslab-1', 'aslab-2'],
                isActive: true,
                updatedAt: 'SERVER_TS',
            })
        );
        expect(logActionInBatchMock).toHaveBeenCalledWith(
            batch,
            'UPDATE',
            'courses',
            'c-1',
            {
                code: 'IF201',
                name: 'Basis Data',
                semester: '2026/2027-Ganjil',
                aslabIds: ['aslab-1'],
                isActive: true,
            },
            {
                code: 'IF201',
                name: 'Basis Data',
                semester: '2026/2027-Ganjil',
                aslabIds: ['aslab-1', 'aslab-2'],
                isActive: true,
            }
        );
        expect(updated.aslabIds).toEqual(['aslab-1', 'aslab-2']);
    });

    it('setCourseActive menonaktifkan mata kuliah dan menulis audit DEACTIVATE', async () => {
        getDocMock.mockResolvedValueOnce(
            snapshot('c-1', {
                code: 'IF201',
                name: 'Basis Data',
                semester: '2026/2027-Ganjil',
                aslabIds: ['aslab-1'],
                isActive: true,
            })
        );

        await setCourseActive('c-1', false);

        expect(batch.update).toHaveBeenCalledWith(
            { collectionName: 'courses', id: 'c-1' },
            { isActive: false, updatedAt: 'SERVER_TS' }
        );
        expect(logActionInBatchMock).toHaveBeenCalledWith(
            batch,
            'DEACTIVATE',
            'courses',
            'c-1',
            { isActive: true },
            { isActive: false }
        );
    });

    it('menolak operasi saat belum login', async () => {
        getFirebaseAuthMock.mockReturnValue({ currentUser: null } as never);

        await expect(
            createCourse({ code: 'IF201', name: 'Basis Data', semester: '2026/2027-Ganjil' })
        ).rejects.toThrow('Sesi login berakhir');
    });
});
