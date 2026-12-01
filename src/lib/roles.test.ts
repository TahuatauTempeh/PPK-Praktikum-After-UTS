import {
    canManageLabs,
    canRunSessions,
    homeHrefFor,
    isStaffRole,
    normalizeUserRole,
} from './roles';

describe('normalizeUserRole', () => {
    it('memetakan asisten lama menjadi asprak', () => {
        expect(normalizeUserRole('asisten')).toBe('asprak');
        expect(normalizeUserRole('asprak')).toBe('asprak');
    });

    it('mengenali aslab dan admin', () => {
        expect(normalizeUserRole('aslab')).toBe('aslab');
        expect(normalizeUserRole('admin')).toBe('admin');
    });

    it('memberi praktikan untuk nilai kosong atau tidak dikenal', () => {
        expect(normalizeUserRole('praktikan')).toBe('praktikan');
        expect(normalizeUserRole(undefined)).toBe('praktikan');
        expect(normalizeUserRole(null)).toBe('praktikan');
        expect(normalizeUserRole('superuser')).toBe('praktikan');
        expect(normalizeUserRole(42)).toBe('praktikan');
    });
});

describe('isStaffRole', () => {
    it('true untuk asprak, aslab, admin; false untuk praktikan', () => {
        expect(isStaffRole('asprak')).toBe(true);
        expect(isStaffRole('aslab')).toBe(true);
        expect(isStaffRole('admin')).toBe(true);
        expect(isStaffRole('praktikan')).toBe(false);
        expect(isStaffRole(undefined)).toBe(false);
    });
});

describe('canManageLabs (BR-01)', () => {
    it('hanya aslab atau admin', () => {
        expect(canManageLabs({ role: 'aslab', isAdmin: false })).toBe(true);
        expect(canManageLabs({ role: 'admin', isAdmin: false })).toBe(true);
        expect(canManageLabs({ role: 'asprak', isAdmin: true })).toBe(true);
    });

    it('menolak asprak biasa, praktikan, dan tanpa profil', () => {
        expect(canManageLabs({ role: 'asprak', isAdmin: false })).toBe(false);
        expect(canManageLabs({ role: 'praktikan', isAdmin: false })).toBe(false);
        expect(canManageLabs(null)).toBe(false);
        expect(canManageLabs(undefined)).toBe(false);
    });
});

describe('canRunSessions (BR-06)', () => {
    it('asprak dan admin boleh; aslab biasa dan praktikan tidak', () => {
        expect(canRunSessions({ role: 'asprak', isAdmin: false })).toBe(true);
        expect(canRunSessions({ role: 'admin', isAdmin: false })).toBe(true);
        expect(canRunSessions({ role: 'aslab', isAdmin: true })).toBe(true);
        expect(canRunSessions({ role: 'aslab', isAdmin: false })).toBe(false);
        expect(canRunSessions({ role: 'praktikan', isAdmin: false })).toBe(false);
    });
});

describe('homeHrefFor', () => {
    it('mengarahkan tiap peran ke rumahnya', () => {
        expect(homeHrefFor(null)).toBe('/login');
        expect(homeHrefFor({ role: 'praktikan', isAdmin: false })).toBe('/(praktikan)');
        expect(homeHrefFor({ role: 'aslab', isAdmin: false })).toBe('/(aslab)/dashboard');
        expect(homeHrefFor({ role: 'asprak', isAdmin: false })).toBe('/asisten');
    });

    it('admin tetap ke area staf lama yang punya tab Admin', () => {
        expect(homeHrefFor({ role: 'asprak', isAdmin: true })).toBe('/asisten');
        expect(homeHrefFor({ role: 'aslab', isAdmin: true })).toBe('/asisten');
    });
});