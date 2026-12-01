/**
 * bulk-staging.ts: evaluasi kelengkapan baris, keputusan accept/deny, dan ringkasan staging
 * (PRD S4 7.1, FR-ASLAB-07). Murni dan tanpa Firebase; konteks (data yang sudah ada, daftar
 * akun) disuplai pemanggil sehingga semua aturan bisa diuji.
 */

import { isValidLatitude, isValidLongitude, isValidRadius, MAX_RADIUS_METERS, MIN_RADIUS_METERS } from '@/lib/geo';
import { isValidGracePeriod, isValidLateFineAmount } from '@/lib/laboratory-policy';
import { LABORATORY_LIMITS, parseCoordinate, parseWholeNumber } from '@/lib/laboratory-validation';
import { normalizeUserRole } from '@/lib/roles';
import {
    DEFAULT_GRACE_PERIOD_MINUTES,
    DEFAULT_LATE_FINE_AMOUNT,
    MAX_GRACE_PERIOD_MINUTES,
    MAX_LATE_FINE_AMOUNT,
    MIN_GRACE_PERIOD_MINUTES,
    MIN_LATE_FINE_AMOUNT,
    type BulkInsertKind,
    type BulkStagingRow,
    type CreateLaboratoryInput,
    type UserProfile,
} from '@/types';

import {
    LAB_COLUMNS,
    PERSON_COLUMNS,
    type BulkRowData,
    type LabRowData,
    type PersonRowData,
} from './csv-bulk';

export type StagingRow = BulkStagingRow<BulkRowData>;

export const REQUIRED_FIELDS: Record<BulkInsertKind, readonly string[]> = {
    laboratories: ['code', 'name', 'building', 'room', 'latitude', 'longitude', 'radiusMeters'],
    praktikan: PERSON_COLUMNS,
    asprak: PERSON_COLUMNS,
};

export const FIELD_LABELS: Record<string, string> = {
    code: 'Kode',
    name: 'Nama',
    building: 'Gedung',
    floor: 'Lantai',
    room: 'Ruang',
    latitude: 'Latitude',
    longitude: 'Longitude',
    radiusMeters: 'Radius (m)',
    gracePeriodMinutes: 'Toleransi (menit)',
    lateFineAmount: 'Denda (Rp)',
    nim: 'NIM',
    email: 'Email',
};

export const ACCOUNT_NOT_FOUND = 'Akun tidak ditemukan';

/** Indeks akun untuk mencocokkan baris CSV: email dahulu, lalu NIM (keputusan A-06). */
export interface UserIndex {
    byEmail: Map<string, UserProfile>;
    byNim: Map<string, UserProfile>;
}

export function buildUserIndex(users: readonly UserProfile[]): UserIndex {
    const byEmail = new Map<string, UserProfile>();
    const byNim = new Map<string, UserProfile>();
    for (const user of users) {
        if (user.email) byEmail.set(user.email.trim().toLowerCase(), user);
        if (user.nim) byNim.set(user.nim.trim().toLowerCase(), user);
    }
    return { byEmail, byNim };
}

export function resolveMatch(data: PersonRowData, index: UserIndex | null): UserProfile | null {
    if (!index) return null;
    const email = data.email.trim().toLowerCase();
    const nim = data.nim.trim().toLowerCase();
    return (email && index.byEmail.get(email)) || (nim && index.byNim.get(nim)) || null;
}

/** Konteks evaluasi; semua opsional agar fungsi tetap murni dan mudah diuji. */
export interface EvalContext {
    /** Kode lab (huruf kecil) yang sudah ada pada mata kuliah terpilih. */
    existingLabCodes?: ReadonlySet<string>;
    /** Akun untuk mencocokkan praktikan/asprak. */
    userIndex?: UserIndex | null;
    /** UID akun yang sudah aktif menjadi anggota lab tujuan. */
    memberUserIds?: ReadonlySet<string>;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isBlank(value: string | undefined): boolean {
    return !value || value.trim() === '';
}

function labIssues(data: LabRowData): { missing: string[]; errors: string[] } {
    const missing = REQUIRED_FIELDS.laboratories.filter(field => isBlank(data[field as keyof LabRowData]));
    const errors: string[] = [];

    const limits: ['code' | 'name' | 'building' | 'floor' | 'room', string][] = [
        ['code', 'Kode'],
        ['name', 'Nama'],
        ['building', 'Gedung'],
        ['floor', 'Lantai'],
        ['room', 'Ruang'],
    ];
    for (const [field, label] of limits) {
        if (data[field].trim().length > LABORATORY_LIMITS[field]) {
            errors.push(`${label} maksimal ${LABORATORY_LIMITS[field]} karakter.`);
        }
    }

    if (!isBlank(data.latitude) && !isValidLatitude(parseCoordinate(data.latitude))) {
        errors.push('Latitude harus angka antara -90 dan 90.');
    }
    if (!isBlank(data.longitude) && !isValidLongitude(parseCoordinate(data.longitude))) {
        errors.push('Longitude harus angka antara -180 dan 180.');
    }
    if (!isBlank(data.radiusMeters) && !isValidRadius(parseWholeNumber(data.radiusMeters))) {
        errors.push(`Radius harus bilangan bulat ${MIN_RADIUS_METERS} sampai ${MAX_RADIUS_METERS} meter.`);
    }
    if (!isBlank(data.gracePeriodMinutes) && !isValidGracePeriod(parseWholeNumber(data.gracePeriodMinutes))) {
        errors.push(`Toleransi harus bilangan bulat ${MIN_GRACE_PERIOD_MINUTES} sampai ${MAX_GRACE_PERIOD_MINUTES} menit.`);
    }
    if (!isBlank(data.lateFineAmount) && !isValidLateFineAmount(parseWholeNumber(data.lateFineAmount))) {
        errors.push(
            `Denda harus bilangan bulat Rp${MIN_LATE_FINE_AMOUNT.toLocaleString('id-ID')} sampai Rp${MAX_LATE_FINE_AMOUNT.toLocaleString('id-ID')}.`
        );
    }
    return { missing, errors };
}

function personIssues(
    kind: 'praktikan' | 'asprak',
    data: PersonRowData,
    ctx: EvalContext
): { missing: string[]; errors: string[] } {
    const missing = REQUIRED_FIELDS[kind].filter(field => isBlank(data[field as keyof PersonRowData]));
    const errors: string[] = [];

    if (!isBlank(data.email) && !EMAIL_PATTERN.test(data.email.trim())) {
        errors.push('Format email tidak valid.');
    }

    // Pencocokan akun hanya bila data cukup; baris yang masih kosong ditandai "perlu dilengkapi".
    if (missing.length === 0 && errors.length === 0) {
        const match = resolveMatch(data, ctx.userIndex ?? null);
        if (!match) {
            errors.push(`${ACCOUNT_NOT_FOUND} (dicocokkan lewat email, lalu NIM).`);
        } else {
            const role = normalizeUserRole(match.role);
            if (kind === 'praktikan' && role !== 'praktikan') {
                errors.push('Akun ini bukan praktikan.');
            } else if (kind === 'asprak' && role !== 'asprak') {
                errors.push('Akun ini bukan asprak.');
            } else if (ctx.memberUserIds?.has(match.id)) {
                errors.push('Akun sudah menjadi anggota laboratorium ini.');
            }
        }
    }
    return { missing, errors };
}

function dedupeKeys(kind: BulkInsertKind, data: BulkRowData, ctx: EvalContext): string[] {
    if (kind === 'laboratories') {
        const code = (data as LabRowData).code.trim().toLowerCase();
        return code ? [`code:${code}`] : [];
    }
    const match = resolveMatch(data as PersonRowData, ctx.userIndex ?? null);
    if (match) return [`uid:${match.id}`];
    const nim = (data as PersonRowData).nim.trim().toLowerCase();
    return nim ? [`nim:${nim}`] : [];
}

/** Hitung ulang kelengkapan semua baris. Keputusan dipertahankan kecuali baris jadi tidak sah. */
export function evaluateRows(
    kind: BulkInsertKind,
    rows: readonly StagingRow[],
    ctx: EvalContext = {}
): StagingRow[] {
    const seen = new Map<string, number>();

    return rows.map(row => {
        const { missing, errors } =
            kind === 'laboratories'
                ? labIssues(row.data as LabRowData)
                : personIssues(kind, row.data as PersonRowData, ctx);
        const validationErrors = [...errors];

        if (kind === 'laboratories') {
            const code = (row.data as LabRowData).code.trim().toLowerCase();
            if (code && ctx.existingLabCodes?.has(code)) {
                validationErrors.push('Kode sudah dipakai laboratorium lain pada mata kuliah ini.');
            }
        }

        for (const key of dedupeKeys(kind, row.data, ctx)) {
            const first = seen.get(key);
            if (first !== undefined) {
                validationErrors.push(`Duplikat dengan baris ${first} dalam berkas.`);
            } else {
                seen.set(key, row.rowIndex);
            }
        }

        const acceptable = missing.length === 0 && validationErrors.length === 0;
        return {
            ...row,
            missingFields: missing,
            validationErrors,
            decision: row.decision === 'accepted' && !acceptable ? 'pending' : row.decision,
        };
    });
}

export type RowStatus = 'valid' | 'incomplete' | 'error';

export function canAccept(row: StagingRow): boolean {
    return row.missingFields.length === 0 && row.validationErrors.length === 0;
}

/** valid = bisa di-Accept; incomplete = ada kolom wajib kosong; error = format/duplikat/akun salah. */
export function rowStatus(row: StagingRow): RowStatus {
    if (row.missingFields.length > 0) return 'incomplete';
    if (row.validationErrors.length > 0) return 'error';
    return 'valid';
}

export interface StagingSummary {
    total: number;
    accepted: number;
    needsCompletion: number;
    denied: number;
}

/** "Perlu Dilengkapi" = baris yang belum didenied dan belum bisa diterima. */
export function summarizeRows(rows: readonly StagingRow[]): StagingSummary {
    return {
        total: rows.length,
        accepted: rows.filter(row => row.decision === 'accepted').length,
        denied: rows.filter(row => row.decision === 'denied').length,
        needsCompletion: rows.filter(row => row.decision !== 'denied' && !canAccept(row)).length,
    };
}

export type StagingAction =
    | { type: 'accept'; rowIndex: number }
    | { type: 'deny'; rowIndex: number }
    | { type: 'reopen'; rowIndex: number }
    | { type: 'acceptAllValid' }
    | { type: 'edit'; rowIndex: number; field: string; value: string }
    | { type: 'addRow' };

export function emptyRowData(kind: BulkInsertKind): BulkRowData {
    const columns = kind === 'laboratories' ? LAB_COLUMNS : PERSON_COLUMNS;
    return Object.fromEntries(columns.map(column => [column, ''])) as BulkRowData;
}

/** Reducer murni untuk staging: accept ditolak untuk baris yang belum lengkap (FR-ASLAB-07). */
export function stagingReducer(
    kind: BulkInsertKind,
    rows: readonly StagingRow[],
    action: StagingAction,
    ctx: EvalContext = {}
): StagingRow[] {
    switch (action.type) {
        case 'accept':
            return rows.map(row =>
                row.rowIndex === action.rowIndex && canAccept(row) ? { ...row, decision: 'accepted' } : row
            );
        case 'deny':
            return rows.map(row => (row.rowIndex === action.rowIndex ? { ...row, decision: 'denied' } : row));
        case 'reopen':
            return rows.map(row => (row.rowIndex === action.rowIndex ? { ...row, decision: 'pending' } : row));
        case 'acceptAllValid':
            return rows.map(row =>
                row.decision === 'pending' && canAccept(row) ? { ...row, decision: 'accepted' } : row
            );
        case 'edit': {
            const edited = rows.map(row =>
                row.rowIndex === action.rowIndex
                    ? {
                        ...row,
                        data: { ...row.data, [action.field]: action.value } as BulkRowData,
                        // Mengedit baris yang sudah diputuskan mengembalikannya ke pending.
                        decision: 'pending' as const,
                    }
                    : row
            );
            return evaluateRows(kind, edited, ctx);
        }
        case 'addRow': {
            const nextIndex = rows.reduce((max, row) => Math.max(max, row.rowIndex), 0) + 1;
            const added: StagingRow = {
                rowIndex: nextIndex,
                data: emptyRowData(kind),
                missingFields: [],
                validationErrors: [],
                decision: 'pending',
            };
            return evaluateRows(kind, [...rows, added], ctx);
        }
    }
}

/** Mengubah baris lab yang sudah valid menjadi input service (default 15 menit dan Rp10.000). */
export function labRowToInput(data: LabRowData, courseId: string): CreateLaboratoryInput {
    return {
        name: data.name.trim(),
        code: data.code.trim(),
        building: data.building.trim(),
        floor: data.floor.trim(),
        room: data.room.trim(),
        latitude: parseCoordinate(data.latitude),
        longitude: parseCoordinate(data.longitude),
        radiusMeters: parseWholeNumber(data.radiusMeters),
        description: '',
        courseId,
        gracePeriodMinutes: isBlank(data.gracePeriodMinutes)
            ? DEFAULT_GRACE_PERIOD_MINUTES
            : parseWholeNumber(data.gracePeriodMinutes),
        lateFineAmount: isBlank(data.lateFineAmount)
            ? DEFAULT_LATE_FINE_AMOUNT
            : parseWholeNumber(data.lateFineAmount),
    };
}