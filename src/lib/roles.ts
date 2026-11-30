/**
 * roles.ts: aturan peran Sprint 4 (PRD 4, BR-01, BR-06, R-05).
 * Satu tempat untuk menormalkan peran dan menjawab "siapa boleh ke mana", supaya
 * guard rute, navigasi, dan layar memakai aturan yang sama dengan firestore.rules.
 */

import type { Href } from 'expo-router';

import type { UserProfile, UserRole } from '@/types';

type RoleSubject = Pick<UserProfile, 'role' | 'isAdmin'> | null | undefined;

/** Akun lama berperan `asisten` dibaca sebagai `asprak` sampai Admin memperbaruinya. */
export function normalizeUserRole(raw: unknown): UserRole {
    if (raw === 'asisten' || raw === 'asprak') return 'asprak';
    if (raw === 'aslab') return 'aslab';
    if (raw === 'admin') return 'admin';
    return 'praktikan';
}

/** Staf = bukan praktikan (asprak, aslab, atau admin). */
export function isStaffRole(role: UserRole | null | undefined): boolean {
    return role === 'asprak' || role === 'aslab' || role === 'admin';
}

/** Boleh mengelola lab, bulk insert, dan transfer: `aslab`, `admin`, atau akun ber-isAdmin (BR-01). */
export function canManageLabs(subject: RoleSubject): boolean {
    if (!subject) return false;
    return subject.role === 'aslab' || subject.role === 'admin' || subject.isAdmin === true;
}

/** Boleh menjalankan sesi (buka/tutup, presensi, izin): `asprak`, `admin`, atau akun ber-isAdmin. */
export function canRunSessions(subject: RoleSubject): boolean {
    if (!subject) return false;
    return subject.role === 'asprak' || subject.role === 'admin' || subject.isAdmin === true;
}

/**
 * Halaman awal setelah login.
 * Aslab ke dashboard; asprak/admin tetap ke area staf lama (`/asisten`) sampai Dev 2/3
 * memindahkannya ke `/(asprak)`; praktikan ke tab praktikan.
 */
export function homeHrefFor(profile: RoleSubject): Href {
    if (!profile) return '/login';
    if (profile.role === 'praktikan') return '/(praktikan)';
    if (profile.role === 'aslab' && profile.isAdmin !== true) return '/(aslab)/dashboard' as Href;
    return '/asisten';
}