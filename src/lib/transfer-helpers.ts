/**
 * transfer-helpers.ts: aturan murni pindah lab (PRD S4 D1-06). Tanpa Firebase.
 * Pindah lab hanya mengubah keanggotaan (`labMemberships`); sesi lama tetap pada lab asalnya.
 */

import type { LabMemberRole } from '@/types';

export const TRANSFER_SAME_LAB = 'TRANSFER_SAME_LAB';
export const TRANSFER_SAME_LAB_MESSAGE = 'Lab asal dan lab tujuan tidak boleh sama.';

export interface TransferMember {
    userId: string;
    userName: string;
    userNim: string;
    userEmail: string;
    memberRole: LabMemberRole;
    courseId: string;
}

export type TransferCheck = { ok: true } | { ok: false; code: typeof TRANSFER_SAME_LAB | 'NO_SELECTION' | 'NO_TARGET'; message: string };

export function validateTransfer(fromLabId: string, toLabId: string, selectedCount: number): TransferCheck {
    if (!fromLabId) return { ok: false, code: 'NO_SELECTION', message: 'Pilih lab asal terlebih dahulu.' };
    if (!toLabId) return { ok: false, code: 'NO_TARGET', message: 'Pilih lab tujuan terlebih dahulu.' };
    if (fromLabId === toLabId) return { ok: false, code: TRANSFER_SAME_LAB, message: TRANSFER_SAME_LAB_MESSAGE };
    if (selectedCount === 0) return { ok: false, code: 'NO_SELECTION', message: 'Pilih minimal satu anggota.' };
    return { ok: true };
}

export function membershipId(laboratoryId: string, userId: string): string {
    return `${laboratoryId}_${userId}`;
}

/** Id anggota yang sudah aktif di lab tujuan; mereka tidak bisa dipindahkan lagi ke sana. */
export function splitByTargetMembership<T extends { userId: string }>(
    members: readonly T[],
    targetActiveUserIds: ReadonlySet<string>
): { movable: T[]; alreadyInTarget: T[] } {
    return {
        movable: members.filter(member => !targetActiveUserIds.has(member.userId)),
        alreadyInTarget: members.filter(member => targetActiveUserIds.has(member.userId)),
    };
}