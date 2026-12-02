/**
 * Data layer Firestore untuk layar Asisten (beranda, jadwal, rekap).
 *
 * Satu sumber listener dipakai bersama supaya jadwal, rekap, dan detail sesi
 * tidak saling berbeda. Preview provider tidak lagi dipakai.
 */

import { useEffect, useMemo, useState } from 'react';

import { useAuth } from '@/context/auth-context';
import { listenAllAttendance, type AttendanceDoc } from '@/lib/attendance-service';
import { listenAllClasses } from '@/lib/class-service';
import { listenAllEnrollments } from '@/lib/enrollment-service';
import { bolehKelolaSesi, hanyaSesiSendiri, pemanggilDari } from '@/lib/session-actions';
import { useFirestoreSchedule } from '@/lib/useSessionFirestore';
import type { Enrollment } from '@/types';

import { keSesiAsisten, pilihTanggalAktif, tanggalHariIniWIB } from './jadwal-aktif';
import {
  buildAssistantAttendance,
  buildAssistantParticipants,
  buildAssistantSessions,
} from './schedule-mapping';
import type {
  AssistantAttendance,
  AssistantParticipant,
  AssistantSession,
} from './schedule-data';

export interface AssistantScheduleData {
  sessions: AssistantSession[];
  attendance: AssistantAttendance[];
  scheduleDate: string;
  loading: boolean;
  error: string | null;
}

export interface AssistantRecapData {
  sessions: AssistantSession[];
  attendance: AssistantAttendance[];
  participants: AssistantParticipant[];
  loading: boolean;
  error: string | null;
}

function useClassNames() {
  const [names, setNames] = useState<ReadonlyMap<string, string>>(new Map());
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const unsub = listenAllClasses(
      (items) => setNames(new Map(items.map((item) => [item.id, item.name]))),
      (message) => setError(message),
    );
    return unsub;
  }, []);

  return { names, error };
}

function useAssistantData() {
  const { profile } = useAuth();
  const { firestoreSessions: semuaSesi, loading, error: scheduleError } = useFirestoreSchedule();
  const { names, error: classError } = useClassNames();
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [attendanceDocs, setAttendanceDocs] = useState<AttendanceDoc[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const unsubEnrollments = listenAllEnrollments(setEnrollments, setError);
    const unsubAttendance = listenAllAttendance(setAttendanceDocs, setError);
    return () => {
      unsubEnrollments();
      unsubAttendance();
    };
  }, []);

  // Sprint 4 (FR-ASPRAK-01): Asprak hanya melihat sesi tanggung jawabnya di jadwal dan rekap.
  const pemanggil = useMemo(() => pemanggilDari(profile), [profile]);
  const terbatas = hanyaSesiSendiri(pemanggil);
  const firestoreSessions = useMemo(
    () => (terbatas ? semuaSesi.filter((sesi) => bolehKelolaSesi(sesi, pemanggil)) : semuaSesi),
    [semuaSesi, pemanggil, terbatas],
  );

  const sessions = useMemo(() => {
    const rosterBySession = new Map(
      buildAssistantSessions(firestoreSessions, enrollments).map(
        (sesi) => [sesi.id, sesi.participantIds] as const,
      ),
    );
    return firestoreSessions.map((sesi) => ({
      ...keSesiAsisten(sesi, names),
      participantIds: rosterBySession.get(sesi.id) ?? [],
    }));
  }, [firestoreSessions, enrollments, names]);

  const attendance = useMemo(() => {
    if (!terbatas) return buildAssistantAttendance(attendanceDocs);
    const idSesi = new Set(firestoreSessions.map((sesi) => sesi.id));
    return buildAssistantAttendance(attendanceDocs.filter((item) => idSesi.has(item.sessionId)));
  }, [attendanceDocs, firestoreSessions, terbatas]);

  return {
    sessions,
    attendance,
    enrollments,
    loading,
    error: error ?? classError ?? scheduleError,
  };
}

export function useAssistantScheduleData(): AssistantScheduleData {
  const { sessions, attendance, loading, error } = useAssistantData();
  const hariIni = tanggalHariIniWIB();

  const scheduleDate = useMemo(
    () => pilihTanggalAktif(sessions.map((sesi) => sesi.date), hariIni) ?? hariIni,
    [sessions, hariIni],
  );

  return { sessions, attendance, scheduleDate, loading, error };
}

export function useAssistantRecapData(): AssistantRecapData {
  const { sessions, attendance, enrollments, loading, error } = useAssistantData();

  const participants = useMemo(
    () => buildAssistantParticipants(enrollments),
    [enrollments],
  );

  return { sessions, attendance, participants, loading, error };
}
