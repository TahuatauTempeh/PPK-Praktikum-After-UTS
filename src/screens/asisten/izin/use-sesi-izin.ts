/**
 * Sesi Firestore untuk menamai izin di sisi Asisten.
 * Sesi dipantau realtime, nama kelas diambil sekali dari class-service (Dev 2).
 * Bentuknya disamakan dengan sesi di Jadwal praktikan lewat toPraktikanSession.
 *
 * Listener ditulis sendiri, bukan listenAllSessions, karena izin perlu tahu saat
 * pemuatan gagal; tanpa itu label "Memuat sesi..." tidak pernah berhenti.
 */

import { collection, onSnapshot } from 'firebase/firestore';
import { useCallback, useEffect, useMemo, useState } from 'react';

import { useAuth } from '@/context/auth-context';
import { getAllClasses } from '@/lib/class-service';
import { COLLECTIONS, getDb } from '@/lib/firebase/firestore';
import { bolehKelolaSesi, hanyaSesiSendiri, pemanggilDari } from '@/lib/session-actions';
import { toPraktikanSession } from '@/screens/praktikan/selectors';
import type { KeadaanSesi } from '@/screens/shared/izin';
import type { PracticumClass, PraktikumSession, Session, SessionStatus } from '@/types';

function teks(nilai: unknown, cadangan = ''): string {
  return typeof nilai === 'string' ? nilai : cadangan;
}

function status(nilai: unknown): SessionStatus {
  return nilai === 'open' || nilai === 'closed' ? nilai : 'scheduled';
}

export interface SesiIzin {
  sessions: Session[];
  keadaan: KeadaanSesi;
  /** True untuk Asprak: hanya sesi tanggung jawabnya yang terlihat (FR-ASPRAK-01, 04). */
  terbatas: boolean;
  /**
   * Menyaring izin atau kesan pesan ke sesi yang terlihat. Untuk Asprak, hasilnya kosong
   * selama daftar sesi belum siap supaya data sesi lain tidak sempat tampil.
   */
  saringMilikSaya: <T extends { sessionId: string }>(items: T[]) => T[];
  /** Memuat ulang daftar sesi setelah galat. */
  ulangi: () => void;
}

export function useSesiIzin(): SesiIzin {
  const { profile } = useAuth();
  const [mentah, setMentah] = useState<PraktikumSession[]>([]);
  const [keadaan, setKeadaan] = useState<KeadaanSesi>('memuat');
  const [kelas, setKelas] = useState<PracticumClass[]>([]);
  const [ulangKe, setUlangKe] = useState(0);

  useEffect(
    () =>
      onSnapshot(
        collection(getDb(), COLLECTIONS.sessions),
        (hasil) => {
          setMentah(
            hasil.docs.map((dok) => {
              const data = dok.data();
              return {
                id: dok.id,
                classId: teks(data.classId),
                title: teks(data.title),
                date: data.date ?? '',
                startTime: teks(data.startTime, '00:00'),
                endTime: teks(data.endTime, '00:00'),
                room: teks(data.room),
                assistantId: teks(data.assistantId),
                ...(Array.isArray(data.asprakIds)
                  ? { asprakIds: data.asprakIds.filter((id: unknown): id is string => typeof id === 'string') }
                  : {}),
                laboratoryId: teks(data.laboratoryId),
                status: status(data.status),
                createdAt: '',
              };
            })
          );
          setKeadaan('siap');
        },
        (error) => {
          console.warn('[izin] daftar sesi gagal dimuat', error);
          setKeadaan('galat');
        }
      ),
    [ulangKe]
  );

  useEffect(() => {
    let aktif = true;
    // Gagal memuat kelas tidak menghalangi izin; nama kelas jatuh ke 'Praktikum'.
    getAllClasses()
      .then((hasil) => aktif && setKelas(hasil))
      .catch((error) => console.warn('[izin] nama kelas gagal dimuat', error));
    return () => {
      aktif = false;
    };
  }, []);

  const pemanggil = useMemo(() => pemanggilDari(profile), [profile]);
  const terbatas = hanyaSesiSendiri(pemanggil);

  const sessions = useMemo(() => {
    const peta = new Map(kelas.map((item) => [item.id, item]));
    return mentah
      .filter((s) => !terbatas || bolehKelolaSesi(s, pemanggil))
      .map((s) => toPraktikanSession(s, peta));
  }, [mentah, kelas, terbatas, pemanggil]);

  const saringMilikSaya = useCallback(
    <T extends { sessionId: string }>(items: T[]): T[] => {
      if (!terbatas) return items;
      if (keadaan !== 'siap') return [];
      const idSesi = new Set(sessions.map((s) => s.id));
      return items.filter((item) => idSesi.has(item.sessionId));
    },
    [terbatas, keadaan, sessions]
  );

  const ulangi = useCallback(() => {
    setKeadaan('memuat');
    setUlangKe((nilai) => nilai + 1);
  }, []);

  return { sessions, keadaan, terbatas, saringMilikSaya, ulangi };
}
