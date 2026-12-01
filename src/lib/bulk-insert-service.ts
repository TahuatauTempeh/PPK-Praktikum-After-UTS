/**
 * bulk-insert-service.ts: baca konteks staging dan simpan baris yang diterima (Dev 1, Sprint 4).
 * - Lab: satu `createLaboratory` per baris (audit log per lab), hasil per baris.
 * - Praktikan/Asprak: `labMemberships/{laboratoryId}_{userId}` + audit, hasil per baris.
 * Kegagalan satu baris tidak membatalkan baris lain; ringkasan berhasil/gagal dikembalikan.
 */

import {
    collection,
    doc,
    getDocs,
    query,
    serverTimestamp,
    where,
    writeBatch,
} from 'firebase/firestore';

import { buildUserIndex, resolveMatch, type StagingRow, type UserIndex } from '@/lib/bulk-staging';
import type { LabRowData, PersonRowData } from '@/lib/csv-bulk';
import { getFirebaseAuth } from '@/lib/firebase/auth';
import { logActionInBatch } from '@/lib/firebase/audit';
import { toUserProfile } from '@/lib/firebase/converters';
import { mapFirebaseError } from '@/lib/firebase/errors';
import { COLLECTIONS, getDb } from '@/lib/firebase/firestore';
import { createLaboratory } from '@/lib/laboratory-service';
import { labRowToInput } from '@/lib/bulk-staging';
import { normalizeUserRole } from '@/lib/roles';
import type { Laboratory, LabMemberRole } from '@/types';

export interface BulkRowResult {
    rowIndex: number;
    ok: boolean;
    message?: string;
}

export interface BulkSaveSummary {
    succeeded: number;
    failed: number;
    results: BulkRowResult[];
}

function summarize(results: BulkRowResult[]): BulkSaveSummary {
    const succeeded = results.filter(result => result.ok).length;
    return { succeeded, failed: results.length - succeeded, results };
}

function errorMessage(error: unknown): string {
    if (typeof error === 'object' && error !== null && 'code' in error) return mapFirebaseError(error).message;
    return error instanceof Error ? error.message : 'Terjadi kesalahan. Coba lagi.';
}

function currentUid(): string {
    const uid = getFirebaseAuth().currentUser?.uid;
    if (!uid) throw new Error('Sesi login berakhir. Masuk kembali lalu coba lagi.');
    return uid;
}

/** Semua akun, untuk mencocokkan email/NIM di staging (staf boleh membaca `users`). */
export async function loadUserIndex(): Promise<UserIndex> {
    const snapshot = await getDocs(collection(getDb(), COLLECTIONS.users));
    return buildUserIndex(snapshot.docs.map(item => toUserProfile(item)));
}

/** UID anggota aktif lab tujuan, untuk menolak baris yang sudah terdaftar. */
export async function loadActiveMemberIds(laboratoryId: string): Promise<Set<string>> {
    const snapshot = await getDocs(
        query(collection(getDb(), COLLECTIONS.labMemberships), where('laboratoryId', '==', laboratoryId))
    );
    const ids = new Set<string>();
    for (const item of snapshot.docs) {
        const data = item.data();
        if (data.isActive !== false && typeof data.userId === 'string') ids.add(data.userId);
    }
    return ids;
}

/** Kode lab (huruf kecil) yang sudah ada pada satu mata kuliah. */
export async function loadLabCodesForCourse(courseId: string): Promise<Set<string>> {
    const snapshot = await getDocs(
        query(collection(getDb(), COLLECTIONS.laboratories), where('courseId', '==', courseId))
    );
    const codes = new Set<string>();
    for (const item of snapshot.docs) {
        const code = item.data().code;
        if (typeof code === 'string') codes.add(code.trim().toLowerCase());
    }
    return codes;
}

/** Menyimpan baris lab berstatus accepted ke bawah satu mata kuliah. */
export async function saveBulkLabs(
    courseId: string,
    rows: readonly StagingRow[]
): Promise<BulkSaveSummary> {
    const results: BulkRowResult[] = [];
    for (const row of rows.filter(item => item.decision === 'accepted')) {
        try {
            await createLaboratory(labRowToInput(row.data as LabRowData, courseId));
            results.push({ rowIndex: row.rowIndex, ok: true });
        } catch (error) {
            results.push({ rowIndex: row.rowIndex, ok: false, message: errorMessage(error) });
        }
    }
    return summarize(results);
}

/** Menyimpan baris praktikan/asprak berstatus accepted sebagai keanggotaan lab tujuan. */
export async function saveBulkMembers(
    kind: 'praktikan' | 'asprak',
    lab: Pick<Laboratory, 'id' | 'courseId'>,
    rows: readonly StagingRow[],
    userIndex: UserIndex
): Promise<BulkSaveSummary> {
    const results: BulkRowResult[] = [];
    let actorUid: string;
    try {
        actorUid = currentUid();
    } catch (error) {
        return summarize(
            rows
                .filter(item => item.decision === 'accepted')
                .map(row => ({ rowIndex: row.rowIndex, ok: false, message: errorMessage(error) }))
        );
    }

    for (const row of rows.filter(item => item.decision === 'accepted')) {
        const match = resolveMatch(row.data as PersonRowData, userIndex);
        if (!match) {
            results.push({ rowIndex: row.rowIndex, ok: false, message: 'Akun tidak ditemukan.' });
            continue;
        }
        const expectedRole = kind === 'praktikan' ? 'praktikan' : 'asprak';
        if (normalizeUserRole(match.role) !== expectedRole) {
            results.push({ rowIndex: row.rowIndex, ok: false, message: `Akun ini bukan ${expectedRole}.` });
            continue;
        }

        try {
            const db = getDb();
            const id = `${lab.id}_${match.id}`;
            const ref = doc(db, COLLECTIONS.labMemberships, id);
            const memberRole: LabMemberRole = kind;
            const payload = {
                id,
                laboratoryId: lab.id,
                courseId: lab.courseId ?? '',
                userId: match.id,
                userName: match.name,
                userNim: match.nim,
                userEmail: match.email,
                memberRole,
                isActive: true,
                assignedBy: actorUid,
                assignedAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
            };
            const batch = writeBatch(db);
            batch.set(ref, payload);
            logActionInBatch(batch, 'ASSIGN', COLLECTIONS.labMemberships, id, null, {
                ...payload,
                assignedAt: undefined,
                updatedAt: undefined,
            });
            await batch.commit();
            results.push({ rowIndex: row.rowIndex, ok: true });
        } catch (error) {
            results.push({ rowIndex: row.rowIndex, ok: false, message: errorMessage(error) });
        }
    }
    return summarize(results);
}