/**
 * laboratory-validation.ts: aturan field laboratorium (PRD 7.3, SRS 6.1, PRD S4 7.1).
 * Murni dan tanpa dependensi Firebase, sehingga mudah diuji dan dipakai form.
 */

import {
    isValidLatitude,
    isValidLongitude,
    isValidRadius,
    MAX_RADIUS_METERS,
    MIN_RADIUS_METERS,
} from '@/lib/geo';
import { isValidGracePeriod, isValidLateFineAmount } from '@/lib/laboratory-policy';
import {
    DEFAULT_GRACE_PERIOD_MINUTES,
    DEFAULT_LATE_FINE_AMOUNT,
    MAX_GRACE_PERIOD_MINUTES,
    MAX_LATE_FINE_AMOUNT,
    MIN_GRACE_PERIOD_MINUTES,
    MIN_LATE_FINE_AMOUNT,
    type CreateLaboratoryInput,
} from '@/types';

export type LaboratoryField =
    | 'name'
    | 'code'
    | 'building'
    | 'floor'
    | 'room'
    | 'latitude'
    | 'longitude'
    | 'radiusMeters'
    | 'description'
    | 'courseId'
    | 'gracePeriodMinutes'
    | 'lateFineAmount';

export type LaboratoryFieldErrors = Partial<Record<LaboratoryField, string>>;

export const LABORATORY_LIMITS = {
    name: 80,
    code: 20,
    building: 80,
    floor: 20,
    room: 40,
    description: 200,
} as const;

export interface LaboratoryValidationOptions {
    /** Lab baru wajib punya mata kuliah (PRD S4 FR-ASLAB-01). Lab lama boleh kosong saat diubah. */
    requireCourse?: boolean;
}

/** Input yang sudah bersih: field Sprint 4 selalu terisi (default bila kosong). */
export type CleanLaboratoryInput = CreateLaboratoryInput & {
    courseId: string;
    gracePeriodMinutes: number;
    lateFineAmount: number;
};

function checkText(
    errors: LaboratoryFieldErrors,
    field: keyof typeof LABORATORY_LIMITS,
    label: string,
    value: string,
    required: boolean
) {
    const trimmed = value.trim();
    if (required && !trimmed) {
        errors[field] = `${label} wajib diisi.`;
    } else if (trimmed.length > LABORATORY_LIMITS[field]) {
        errors[field] = `${label} maksimal ${LABORATORY_LIMITS[field]} karakter.`;
    }
}

/** Mengembalikan pesan per field; objek kosong berarti input valid. */
export function getLaboratoryFieldErrors(
    input: CreateLaboratoryInput,
    options: LaboratoryValidationOptions = {}
): LaboratoryFieldErrors {
    const errors: LaboratoryFieldErrors = {};

    checkText(errors, 'name', 'Nama', input.name, true);
    checkText(errors, 'code', 'Kode', input.code, true);
    checkText(errors, 'building', 'Gedung', input.building, true);
    checkText(errors, 'floor', 'Lantai', input.floor, false);
    checkText(errors, 'room', 'Ruang', input.room, true);
    checkText(errors, 'description', 'Deskripsi', input.description, false);

    if (!isValidLatitude(input.latitude)) {
        errors.latitude = 'Latitude harus berupa angka antara -90 dan 90.';
    }
    if (!isValidLongitude(input.longitude)) {
        errors.longitude = 'Longitude harus berupa angka antara -180 dan 180.';
    }
    if (!isValidRadius(input.radiusMeters)) {
        errors.radiusMeters = `Radius harus antara ${MIN_RADIUS_METERS} dan ${MAX_RADIUS_METERS} meter.`;
    }

    if (options.requireCourse && !(input.courseId ?? '').trim()) {
        errors.courseId = 'Pilih mata kuliah.';
    }
    if (input.gracePeriodMinutes !== undefined && !isValidGracePeriod(input.gracePeriodMinutes)) {
        errors.gracePeriodMinutes = `Toleransi keterlambatan harus bilangan bulat ${MIN_GRACE_PERIOD_MINUTES} sampai ${MAX_GRACE_PERIOD_MINUTES} menit.`;
    }
    if (input.lateFineAmount !== undefined && !isValidLateFineAmount(input.lateFineAmount)) {
        errors.lateFineAmount = `Denda harus bilangan bulat Rp${MIN_LATE_FINE_AMOUNT.toLocaleString('id-ID')} sampai Rp${MAX_LATE_FINE_AMOUNT.toLocaleString('id-ID')}.`;
    }

    return errors;
}

/** Melempar Error berisi pesan field pertama yang gagal; mengembalikan input yang sudah di-trim. */
export function validateLaboratoryInput(
    input: CreateLaboratoryInput,
    options: LaboratoryValidationOptions = {}
): CleanLaboratoryInput {
    const errors = getLaboratoryFieldErrors(input, options);
    const first = Object.values(errors)[0];
    if (first) throw new Error(first);

    return {
        name: input.name.trim(),
        code: input.code.trim(),
        building: input.building.trim(),
        floor: input.floor.trim(),
        room: input.room.trim(),
        latitude: input.latitude,
        longitude: input.longitude,
        radiusMeters: input.radiusMeters,
        description: input.description.trim(),
        courseId: (input.courseId ?? '').trim(),
        gracePeriodMinutes: input.gracePeriodMinutes ?? DEFAULT_GRACE_PERIOD_MINUTES,
        lateFineAmount: input.lateFineAmount ?? DEFAULT_LATE_FINE_AMOUNT,
    };
}

/** Mengubah teks form menjadi angka; teks kosong atau tidak valid menjadi NaN. */
export function parseCoordinate(text: string): number {
    const normalized = text.trim().replace(',', '.');
    return normalized === '' ? Number.NaN : Number(normalized);
}

/** Bilangan bulat dari teks form; titik, koma, dan spasi pemisah ribuan diabaikan ("10.000" jadi 10000). */
export function parseWholeNumber(text: string): number {
    const digits = text.replace(/[.,\s]/g, '');
    return /^\d+$/.test(digits) ? Number(digits) : Number.NaN;
}