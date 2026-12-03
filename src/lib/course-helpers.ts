/**
 * course-helpers.ts: fungsi murni untuk mata kuliah (tanpa runtime Firebase, mudah diuji).
 */

import type { DocumentData, DocumentSnapshot } from 'firebase/firestore';

import type { Course, CreateCourseInput, UserProfile } from '@/types';

export type CourseField = 'code' | 'name' | 'semester';
export type CourseFieldErrors = Partial<Record<CourseField, string>>;

export const COURSE_LIMITS = {
    code: 20,
    name: 80,
    semester: 40,
} as const;

export interface CleanCourseInput {
    code: string;
    name: string;
    semester: string;
    aslabIds: string[];
}

export function normalizeAslabIds(raw: unknown): string[] {
    if (!Array.isArray(raw)) return [];
    const seen = new Set<string>();
    const ids: string[] = [];
    for (const item of raw) {
        if (typeof item !== 'string') continue;
        const trimmed = item.trim();
        if (!trimmed || seen.has(trimmed)) continue;
        seen.add(trimmed);
        ids.push(trimmed);
    }
    return ids;
}

export function getCourseFieldErrors(input: CreateCourseInput): CourseFieldErrors {
    const errors: CourseFieldErrors = {};
    const code = input.code.trim();
    const name = input.name.trim();
    const semester = input.semester.trim();

    if (!code) errors.code = 'Kode mata kuliah wajib diisi.';
    else if (code.length > COURSE_LIMITS.code) errors.code = `Kode maksimal ${COURSE_LIMITS.code} karakter.`;

    if (!name) errors.name = 'Nama mata kuliah wajib diisi.';
    else if (name.length > COURSE_LIMITS.name) errors.name = `Nama maksimal ${COURSE_LIMITS.name} karakter.`;

    if (!semester) errors.semester = 'Semester wajib diisi.';
    else if (semester.length > COURSE_LIMITS.semester) {
        errors.semester = `Semester maksimal ${COURSE_LIMITS.semester} karakter.`;
    }

    return errors;
}

export function validateCourseInput(input: CreateCourseInput): CleanCourseInput {
    const errors = getCourseFieldErrors(input);
    const first = Object.values(errors)[0];
    if (first) throw new Error(first);

    return {
        code: input.code.trim(),
        name: input.name.trim(),
        semester: input.semester.trim(),
        aslabIds: normalizeAslabIds(input.aslabIds),
    };
}

export function toCourse(snapshot: DocumentSnapshot<DocumentData>): Course {
    const data = snapshot.data() ?? {};
    return {
        id: snapshot.id,
        code: typeof data.code === 'string' ? data.code : '',
        name: typeof data.name === 'string' ? data.name : '',
        semester: typeof data.semester === 'string' ? data.semester : '',
        aslabIds: normalizeAslabIds(data.aslabIds),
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