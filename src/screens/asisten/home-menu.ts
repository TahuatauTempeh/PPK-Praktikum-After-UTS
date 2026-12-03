import type { Href } from 'expo-router';

import type { ScheduleIconName } from './components/schedule-icon';

/** Kelompok tile di Beranda supaya menu harian, tinjauan, dan pengelolaan data tidak bercampur. */
export type HomeMenuGroup = 'praktikum' | 'tinjau' | 'kelola';

export const homeMenuGroups: { id: HomeMenuGroup; title: string }[] = [
  { id: 'praktikum', title: 'PRAKTIKUM' },
  { id: 'tinjau', title: 'TINJAU' },
  { id: 'kelola', title: 'KELOLA DATA' },
];

export type HomeMenuItem = {
  id: string;
  title: string;
  icon: ScheduleIconName;
  href: Href;
  group: HomeMenuGroup;
};

// Urutan di dalam array menentukan urutan tile di tiap kelompok.
export const homeMenu: HomeMenuItem[] = [
  // Praktikum harian.
  // Sprint 4 (Dev 2): sesi tanggung jawab Asprak. Hanya tampil untuk peran asprak.
  { id: 'sesi-saya', title: 'Sesi Saya', icon: 'doorOpen', href: '/(asprak)/sesi' as Href, group: 'praktikum' },
  { id: 'jadwal', title: 'Jadwal', icon: 'calendar', href: '/asisten/jadwal', group: 'praktikum' },
  { id: 'rekap', title: 'Rekap', icon: 'chartPrimary', href: '/asisten/rekap', group: 'praktikum' },
  { id: 'peta', title: 'Peta', icon: 'pin', href: '/asisten/peta' as Href, group: 'praktikum' },
  // Tinjauan masukan praktikan.
  { id: 'izin', title: 'Izin', icon: 'formInfo', href: '/asisten/izin', group: 'tinjau' },
  { id: 'kesan-pesan', title: 'Kesan Pesan', icon: 'formCheck', href: '/asisten/kesan-pesan' as Href, group: 'tinjau' },
  // Pengelolaan data yang jarang dibuka.
  { id: 'atur-sesi', title: 'Atur Sesi', icon: 'clock', href: '/asisten/atur-sesi' as Href, group: 'kelola' },
  { id: 'kelas', title: 'Kelas', icon: 'calendarPlus', href: '/asisten/kelas' as Href, group: 'kelola' },
  { id: 'peserta', title: 'Peserta', icon: 'usersPrimary', href: '/asisten/peserta' as Href, group: 'kelola' },
  { id: 'lab', title: 'Lab', icon: 'formPin', href: '/(aslab)/lab' as Href, group: 'kelola' },
];