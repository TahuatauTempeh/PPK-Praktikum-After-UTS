/**
 * dashboard-service.ts: listener realtime Dashboard Aslab (Sprint 4, Dev 3).
 * Hanya membaca; seluruh perhitungan ada di `dashboard-aggregator.ts`.
 */

import { collection, onSnapshot, type DocumentData } from 'firebase/firestore';

import type { DashboardFine, DashboardMembership } from '@/lib/dashboard-aggregator';
import { mapFirebaseError } from '@/lib/firebase/errors';
import { COLLECTIONS, getDb } from '@/lib/firebase/firestore';
import type { FinePaymentStatus, LabMemberRole, TimestampValue } from '@/types';

const MEMBER_ROLES: readonly LabMemberRole[] = ['praktikan', 'asprak', 'aslab'];
const FINE_STATUSES: readonly FinePaymentStatus[] = ['unpaid', 'pending', 'success', 'failed'];

const text = (value: unknown) => (typeof value === 'string' ? value : '');

export function toDashboardMembership(data: DocumentData): DashboardMembership | null {
  const memberRole = MEMBER_ROLES.find((role) => role === data.memberRole);
  if (!memberRole || !text(data.laboratoryId) || !text(data.userId)) return null;
  return {
    laboratoryId: data.laboratoryId,
    userId: data.userId,
    memberRole,
    isActive: data.isActive !== false,
  };
}

export function toDashboardFine(id: string, data: DocumentData): DashboardFine {
  return {
    id,
    userId: text(data.userId),
    userName: text(data.userName),
    userNim: text(data.userNim),
    sessionId: text(data.sessionId),
    sessionTitle: text(data.sessionTitle),
    sessionDate: text(data.sessionDate),
    laboratoryId: text(data.laboratoryId),
    amount: typeof data.amount === 'number' && Number.isFinite(data.amount) ? data.amount : 0,
    status: FINE_STATUSES.find((status) => status === data.status) ?? 'unpaid',
    paidAt: (data.paidAt ?? null) as TimestampValue | null,
  };
}

/** Semua keanggotaan lab; agregator menyaring lab kelolaan. */
export function listenLabMemberships(
  onData: (items: DashboardMembership[]) => void,
  onError?: (message: string) => void
): () => void {
  return onSnapshot(
    collection(getDb(), COLLECTIONS.labMemberships),
    (snapshot) =>
      onData(
        snapshot.docs
          .map((item) => toDashboardMembership(item.data()))
          .filter((item): item is DashboardMembership => item !== null)
      ),
    (error) => onError?.(mapFirebaseError(error).message)
  );
}

/**
 * Status sinkron: `true` saat data belum dikonfirmasi server (offline atau cache).
 * Firestore tidak memanggil `onError` ketika offline, jadi status ini dibaca dari metadata.
 * shortcut: memantau satu koleksi sebagai wakil koneksi bersama; pantau per koleksi bila perlu.
 */
export function listenSyncState(onChange: (fromCache: boolean) => void): () => void {
  return onSnapshot(
    collection(getDb(), COLLECTIONS.laboratories),
    { includeMetadataChanges: true },
    (snapshot) => onChange(snapshot.metadata.fromCache),
    () => undefined
  );
}

/** Semua tagihan denda; agregator menyaring lab kelolaan dan periode. */
export function listenDashboardFines(
  onData: (items: DashboardFine[]) => void,
  onError?: (message: string) => void
): () => void {
  return onSnapshot(
    collection(getDb(), COLLECTIONS.fines),
    (snapshot) => onData(snapshot.docs.map((item) => toDashboardFine(item.id, item.data()))),
    (error) => onError?.(mapFirebaseError(error).message)
  );
}
