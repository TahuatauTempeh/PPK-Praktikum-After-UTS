import type { DocumentData, DocumentSnapshot } from 'firebase/firestore';

import { filterCoursesForAslab, toCourse } from './course-helpers';
import type { Course } from '@/types';

function snapshot(id: string, data: Record<string, unknown> | null): DocumentSnapshot<DocumentData> {
    return { id, data: () => data } as unknown as DocumentSnapshot<DocumentData>;
}

function course(id: string, over: Partial<Course> = {}): Course {
    return {
        id,
        code: id.toUpperCase(),
        name: `MK ${id}`,
        semester: '2026/2027-Ganjil',
        aslabIds: [],
        isActive: true,
        createdAt: '',
        updatedAt: '',
        ...over,
    };
}

describe('toCourse', () => {
    it('membaca dokumen lengkap', () => {
        expect(
            toCourse(
                snapshot('c1', {
                    code: 'IF201',
                    name: 'Basis Data',
                    semester: '2026/2027-Ganjil',
                    aslabIds: ['u1', 7, 'u2'],
                    isActive: true,
                })
            )
        ).toMatchObject({ id: 'c1', code: 'IF201', name: 'Basis Data', aslabIds: ['u1', 'u2'], isActive: true });
    });

    it('memberi nilai aman untuk dokumen kosong', () => {
        expect(toCourse(snapshot('c2', null))).toMatchObject({
            code: '',
            name: '',
            aslabIds: [],
            isActive: true,
        });
    });
});

describe('filterCoursesForAslab', () => {
    const all = [
        course('b', { aslabIds: ['aslab-1'] }),
        course('a', { aslabIds: ['aslab-1', 'aslab-2'] }),
        course('c', { aslabIds: ['aslab-2'] }),
        course('d', { aslabIds: ['aslab-1'], isActive: false }),
    ];

    it('aslab hanya melihat mata kuliah aktif miliknya, urut kode', () => {
        const result = filterCoursesForAslab(all, { id: 'aslab-1', role: 'aslab', isAdmin: false });
        expect(result.map(item => item.id)).toEqual(['a', 'b']);
    });

    it('admin melihat semua yang aktif', () => {
        const result = filterCoursesForAslab(all, { id: 'x', role: 'admin', isAdmin: false });
        expect(result.map(item => item.id)).toEqual(['a', 'b', 'c']);
        expect(filterCoursesForAslab(all, { id: 'x', role: 'aslab', isAdmin: true })).toHaveLength(3);
    });

    it('tanpa profil tidak ada hasil', () => {
        expect(filterCoursesForAslab(all, null)).toEqual([]);
    });
});