/**
 * course-service.ts: baca mata kuliah (Dev 1, Sprint 4).
 * Mata kuliah dibuat/diubah lewat Firebase Console atau seed; aplikasi hanya membaca.
 */

import { collection, doc, getDoc, onSnapshot } from 'firebase/firestore';

import { mapFirebaseError } from '@/lib/firebase/errors';
import { COLLECTIONS, getDb } from '@/lib/firebase/firestore';
import type { Course } from '@/types';

import { sortCourses, toCourse } from './course-helpers';

export { filterCoursesForAslab } from './course-helpers';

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
    const snapshot = await getDoc(doc(getDb(), COLLECTIONS.courses, id));
    return snapshot.exists() ? toCourse(snapshot) : null;
}