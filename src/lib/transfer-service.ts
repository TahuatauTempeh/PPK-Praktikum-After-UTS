/**
 * transfer-service.ts: pindah lab untuk praktikan dan Aslab (Dev 1, Sprint 4, D1-06).
 * Hanya `labMemberships` yang berubah: keanggotaan lama dinonaktifkan, keanggotaan di lab
 * tujuan dibuat/diaktifkan. `sessions.laboratoryId` TIDAK disentuh, jadi riwayat sesi aman.
 * Tiap anggota diproses dalam satu batch atomik beserta audit log; kegagalan satu anggota
 * tidak membatalkan anggota lain.
 */

import {
    arrayRemove,
    arrayUnion,
    collection,
    doc,
    getDocs,
    query,
    serverTimestamp,
    where,
    writeBatch,
} from 'firebase/firestore';

import { getFirebaseAuth } from '@/lib/firebase/auth';
import { logActionInBatch } from '@/lib/firebase/audit';
import { mapFirebaseError } from '@/lib/firebase/errors';
import { COLLECTIONS, getDb } from '@/lib/firebase/firestore';
import {
    membershipId,
    splitByTargetMembership,
    validateTransfer,
    type TransferMember,
} from '@/lib/transfer-helpers';
import type { LabMemberRole, Laboratory } from '@/types';

const MEMBER_ROLES: LabMemberRole[] = ['praktikan', 'asprak', 'aslab'];

export interface TransferResult {
    userId: string;
    userName: string;
    ok: boolean;
    message?: string;
}

export interface TransferSummary {
    succeeded: number;
    failed: number;
    results: TransferResult[];
}

function toMember(data: Record<string, unknown>): TransferMember | null {
    if (typeof data.userId !== 'string' || data.isActive === false) return null;
    const role = data.memberRole;
    if (typeof role !== 'string' || !MEMBER_ROLES.includes(role as LabMemberRole)) return null;
    const str = (value: unknown) => (typeof value === 'string' ? value : '');
    return {
        userId: data.userId,
        userName: str(data.userName),
        userNim: str(data.userNim),
        userEmail: str(data.userEmail),
        memberRole: role as LabMemberRole,
        courseId: str(data.courseId),
    };
}

/** Anggota aktif satu lab (praktikan, asprak, aslab), urut nama. */
export async function loadActiveMembers(laboratoryId: string): Promise<TransferMember[]> {
    const snapshot = await getDocs(
        query(collection(getDb(), COLLECTIONS.labMemberships), where('laboratoryId', '==', laboratoryId))
    );
    return snapshot.docs
        .map(item => toMember(item.data()))
        .filter((member): member is TransferMember => member !== null)
        .sort((a, b) => a.userName.localeCompare(b.userName, 'id'));
}

function errorMessage(error: unknown): string {
    if (typeof error === 'object' && error !== null && 'code' in error) return mapFirebaseError(error).message;
    return error instanceof Error ? error.message : 'Terjadi kesalahan. Coba lagi.';
}

/** Memindahkan anggota terpilih dari lab asal ke lab tujuan. */
export async function transferMembers(
    from: Pick<Laboratory, 'id' | 'courseId'>,
    to: Pick<Laboratory, 'id' | 'courseId'>,
    members: readonly TransferMember[]
): Promise<TransferSummary> {
    const check = validateTransfer(from.id, to.id, members.length);
    if (!check.ok) throw new Error(check.message);

    const actorUid = getFirebaseAuth().currentUser?.uid;
    if (!actorUid) throw new Error('Sesi login berakhir. Masuk kembali lalu coba lagi.');

    const db = getDb();
    const targetMembers = await loadActiveMembers(to.id);
    const { movable, alreadyInTarget } = splitByTargetMembership(
        members,
        new Set(targetMembers.map(member => member.userId))
    );

    const results: TransferResult[] = alreadyInTarget.map(member => ({
        userId: member.userId,
        userName: member.userName,
        ok: false,
        message: 'Sudah menjadi anggota lab tujuan.',
    }));

    // Dokumen tujuan yang pernah ada (nonaktif) diperbarui; yang belum ada dibuat baru.
    const existingTargetSnapshot = await getDocs(
        query(collection(db, COLLECTIONS.labMemberships), where('laboratoryId', '==', to.id))
    );
    const existingTargetIds = new Set(existingTargetSnapshot.docs.map(item => item.id));

    for (const member of movable) {
        try {
            const fromId = membershipId(from.id, member.userId);
            const toId = membershipId(to.id, member.userId);
            const batch = writeBatch(db);

            batch.update(doc(db, COLLECTIONS.labMemberships, fromId), {
                isActive: false,
                assignedBy: actorUid,
                updatedAt: serverTimestamp(),
            });

            const base = {
                id: toId,
                laboratoryId: to.id,
                courseId: to.courseId ?? '',
                userId: member.userId,
                userName: member.userName,
                userNim: member.userNim,
                userEmail: member.userEmail,
                memberRole: member.memberRole,
                isActive: true,
                assignedBy: actorUid,
                updatedAt: serverTimestamp(),
            };
            if (existingTargetIds.has(toId)) {
                batch.update(doc(db, COLLECTIONS.labMemberships, toId), base);
            } else {
                batch.set(doc(db, COLLECTIONS.labMemberships, toId), { ...base, assignedAt: serverTimestamp() });
            }

            // Aslab yang pindah juga memindahkan cakupan kelolanya (`aslabIds`) agar daftar lab di layar tetap benar.
            if (member.memberRole === 'aslab') {
                batch.update(doc(db, COLLECTIONS.laboratories, from.id), {
                    aslabIds: arrayRemove(member.userId),
                    updatedAt: serverTimestamp(),
                    updatedBy: actorUid,
                });
                logActionInBatch(
                    batch,
                    'UPDATE',
                    COLLECTIONS.laboratories,
                    from.id,
                    { aslabIdMember: member.userId },
                    { aslabIdMember: null }
                );
                batch.update(doc(db, COLLECTIONS.laboratories, to.id), {
                    aslabIds: arrayUnion(member.userId),
                    updatedAt: serverTimestamp(),
                    updatedBy: actorUid,
                });
                logActionInBatch(
                    batch,
                    'UPDATE',
                    COLLECTIONS.laboratories,
                    to.id,
                    { aslabIdMember: null },
                    { aslabIdMember: member.userId }
                );
            }

            logActionInBatch(
                batch,
                'TRANSFER',
                COLLECTIONS.labMemberships,
                toId,
                { laboratoryId: from.id, isActive: true },
                { laboratoryId: to.id, isActive: true, userId: member.userId, memberRole: member.memberRole }
            );
            await batch.commit();
            results.push({ userId: member.userId, userName: member.userName, ok: true });
        } catch (error) {
            results.push({ userId: member.userId, userName: member.userName, ok: false, message: errorMessage(error) });
        }
    }

    const succeeded = results.filter(result => result.ok).length;
    return { succeeded, failed: results.length - succeeded, results };
}