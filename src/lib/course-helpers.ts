/**
 * course-helpers.ts: fungsi murni untuk mata kuliah (tanpa runtime Firebase, mudah diuji).
 */

import type { DocumentData, DocumentSnapshot } from 'firebase/firestore';

import type { Course, UserProfile } from '@/types';

export function toCourse(snapshot: DocumentSnapshot<DocumentData>): Course {
    const data = snapshot.data() ?? {};
    return {
        id: snapshot.id,
        code: typeof data.code === 'string' ? data.code : '',
        name: typeof data.name === 'string' ? data.name : '',
        semester: typeof data.semester === 'string' ? data.semester : '',
        aslabIds: Array.isArray(data.aslabIds)
            ? data.aslabIds.filter((id: unknown): id is string => typeof id === 'string')
            : [],
        isActive: data.isActive !== false,
        createdAt: data.createdAt ?? '',
        updatedAt: data.updatedAt ?? '',
    };
}

export function sortCourses(courses: Course[]): Course[] {
    return [...courses].sort((a, b) => a.code.localeCompare(b.code) || a.name.localeCompare(b.name));
}

/**
 * Mata kuliah yang boleh dikelola pengguna: yang aktif dan memuat UID-nya di `aslabIds`.
 * Admin melihat semua mata kuliah aktif.
 */
export function filterCoursesForAslab(
    courses: Course[],
    profile: Pick<UserProfile, 'id' | 'role' | 'isAdmin'> | null | undefined
): Course[] {
    if (!profile) return [];
    const isAdmin = profile.isAdmin === true || profile.role === 'admin';
    return sortCourses(
        courses.filter(course => course.isActive && (isAdmin || course.aslabIds.includes(profile.id)))
    );
}