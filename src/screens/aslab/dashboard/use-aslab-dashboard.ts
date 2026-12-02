import { useEffect, useMemo, useState } from 'react';

import { useAuth } from '@/context/auth-context';
import { listenAllAttendance, type AttendanceDoc } from '@/lib/attendance-service';
import { listenCourses } from '@/lib/course-service';
import {
  aggregateDashboard,
  filterManagedLabs,
  type DashboardFine,
  type DashboardMembership,
  type DashboardSummary,
} from '@/lib/dashboard-aggregator';
import { listenDashboardFines, listenLabMemberships, listenSyncState } from '@/lib/dashboard-service';
import { listenLaboratories } from '@/lib/laboratory-service';
import { listenAllSessions, type FirestoreSession } from '@/lib/session-actions';
import type { Course, DashboardPeriodFilter, Laboratory } from '@/types';

type Listen<T> = (onData: (items: T[]) => void, onError?: (message: string) => void) => () => void;

/** Satu listener koleksi: `null` berarti data pertama belum datang. */
function useCollection<T>(listen: Listen<T>) {
  const [items, setItems] = useState<T[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(
    () =>
      listen(
        (next) => {
          setItems(next);
          setError(null);
        },
        setError
      ),
    [listen]
  );
  return { items, error };
}

/** Jam dinding per menit supaya status "Sedang Berlangsung" ikut bergeser tanpa data baru. */
function useMinuteClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(id);
  }, []);
  return now;
}

export interface AslabDashboardState {
  summary: DashboardSummary<FirestoreSession>;
  labNames: ReadonlyMap<string, string>;
  loading: boolean;
  error: string | null;
  /** Terpisah agar dashboard tetap tampil saat rules `fines` belum mengizinkan baca. */
  finesError: string | null;
  /** `true` saat data berasal dari cache (offline) dan mungkin belum terbaru atau kosong. */
  stale: boolean;
}

export function useAslabDashboard(filter: DashboardPeriodFilter, offset: number): AslabDashboardState {
  const { profile } = useAuth();
  const now = useMinuteClock();

  const labs = useCollection<Laboratory>(listenLaboratories);
  const courses = useCollection<Course>(listenCourses);
  const sessions = useCollection<FirestoreSession>(listenAllSessions);
  const memberships = useCollection<DashboardMembership>(listenLabMemberships);
  const attendance = useCollection<AttendanceDoc>(listenAllAttendance);
  const fines = useCollection<DashboardFine>(listenDashboardFines);
  const [stale, setStale] = useState(false);
  useEffect(() => listenSyncState(setStale), []);

  const managedLabs = useMemo(
    () => filterManagedLabs(labs.items ?? [], courses.items ?? [], profile),
    [labs.items, courses.items, profile]
  );

  const summary = useMemo(
    () =>
      aggregateDashboard(
        {
          labs: managedLabs,
          memberships: memberships.items ?? [],
          sessions: sessions.items ?? [],
          // Dokumen presensi dibaca utuh, jadi `attendanceStatus` dari Dev 2 ikut terbawa.
          attendance: attendance.items ?? [],
          fines: fines.items ?? [],
        },
        filter,
        now,
        offset
      ),
    [managedLabs, memberships.items, sessions.items, attendance.items, fines.items, filter, now, offset]
  );

  const labNames = useMemo(() => new Map(managedLabs.map((lab) => [lab.id, lab.name])), [managedLabs]);

  const coreError =
    labs.error ?? courses.error ?? sessions.error ?? memberships.error ?? attendance.error;
  const loading =
    !coreError &&
    [labs, courses, sessions, memberships, attendance].some((source) => source.items === null);

  return { summary, labNames, loading, error: coreError, finesError: fines.error, stale };
}
