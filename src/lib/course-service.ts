/**
 * course-service.ts: CRUD mata kuliah dan penugasan Aslab pengampu (Sprint 4).
 * Mata kuliah tidak dihapus permanen; `setCourseActive` adalah soft delete.
 * Setiap tulis dicatat ke auditLogs lewat logActionInBatch.
 */

import { collection, doc, getDoc, onSnapshot, serverTimestamp, writeBatch } from 'firebase/firestore';

import { getFirebaseAuth } from '@/lib/firebase/auth';
import { logActionInBatch } from '@/lib/firebase/audit';
import { mapFirebaseError } from '@/lib/firebase/errors';
import { COLLECTIONS, getDb } from '@/lib/firebase/firestore';
import type { Course, CreateCourseInput, UpdateCourseInput } from '@/types';

import { sortCourses, toCourse, validateCourseInput } from './course-helpers';

export { filterCoursesForAslab } from './course-helpers';

function currentUid(): string {
    const uid = getFirebaseAuth().currentUser?.uid;
    if (!uid) throw new Error('Sesi login berakhir. Masuk kembali untuk mengubah mata kuliah.');
    return uid;
}

function rethrow(error: unknown): never {
    if (typeof error === 'object' && error !== null && 'code' in error) {
        throw new Error(mapFirebaseError(error).message);
    }
    if (error instanceof Error) throw error;
    throw new Error('Terjadi kesalahan. Coba lagi.');
}

function auditSnapshot(course: Pick<Course, 'code' | 'name' | 'semester' | 'aslabIds' | 'isActive'>) {
    return {
        code: course.code,
        name: course.name,
        semester: course.semester,
        aslabIds: course.aslabIds,
        isActive: course.isActive,
    };
}

/** Listener realtime semua mata kuliah, urut kode. */
export function listenCourses(
    onData: (items: Course[]) => void,
    onError?: (message: string) => void
): () => void {
    return onSnapshot(
        collection(getDb(), COLLECTIONS.courses),
        snapshot => onData(sortCourses(snapshot.docs.map(toCourse))),
        error => onError?.(mapFirebaseError(error).message)
    );
}

export async function getCourseById(id: string): Promise<Course | null> {
    try {
        const snapshot = await getDoc(doc(getDb(), COLLECTIONS.courses, id));
        return snapshot.exists() ? toCourse(snapshot) : null;
    } catch (error) {
        rethrow(error);
    }
}

export async function createCourse(input: CreateCourseInput): Promise<Course> {
    const clean = validateCourseInput(input);
    currentUid();

    try {
        const db = getDb();
        const ref = doc(collection(db, COLLECTIONS.courses));
        const batch = writeBatch(db);
        const after = { ...clean, isActive: true };
        batch.set(ref, {
            ...after,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
        });
        logActionInBatch(batch, 'CREATE', COLLECTIONS.courses, ref.id, null, after);
        await batch.commit();

        const created = await getDoc(ref);
        if (created.exists()) return toCourse(created);
        const now = new Date().toISOString();
        return {
            id: ref.id,
            ...after,
            createdAt: now,
            updatedAt: now,
        };
    } catch (error) {
        rethrow(error);
    }
}

export async function updateCourse(id: string, input: UpdateCourseInput): Promise<Course> {
    currentUid();

    try {
        const db = getDb();
        const ref = doc(db, COLLECTIONS.courses, id);
        const currentSnap = await getDoc(ref);
        if (!currentSnap.exists()) throw new Error('Mata kuliah tidak ditemukan.');

        const current = toCourse(currentSnap);
        const merged = validateCourseInput({
            code: input.code ?? current.code,
            name: input.name ?? current.name,
            semester: input.semester ?? current.semester,
            aslabIds: input.aslabIds ?? current.aslabIds,
        });
        const isActive = input.isActive ?? current.isActive;
        const after = { ...merged, isActive };

        const batch = writeBatch(db);
        batch.update(ref, {
            ...after,
            updatedAt: serverTimestamp(),
        });
        logActionInBatch(batch, 'UPDATE', COLLECTIONS.courses, id, auditSnapshot(current), after);
        await batch.commit();

        return { ...current, ...after };
    } catch (error) {
        rethrow(error);
    }
}

/** Soft delete: mata kuliah tetap ada agar laboratorium lama masih punya referensi. */
export async function setCourseActive(id: string, isActive: boolean): Promise<void> {
    currentUid();

    try {
        const db = getDb();
        const ref = doc(db, COLLECTIONS.courses, id);
        const currentSnap = await getDoc(ref);
        if (!currentSnap.exists()) throw new Error('Mata kuliah tidak ditemukan.');

        const current = toCourse(currentSnap);
        if (current.isActive === isActive) return;

        const batch = writeBatch(db);
        batch.update(ref, { isActive, updatedAt: serverTimestamp() });
        logActionInBatch(
            batch,
            isActive ? 'ACTIVATE' : 'DEACTIVATE',
            COLLECTIONS.courses,
            id,
            { isActive: current.isActive },
            { isActive }
        );
        await batch.commit();
    } catch (error) {
        rethrow(error);
    }
}
