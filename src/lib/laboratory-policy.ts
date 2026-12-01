/**
 * laboratory-policy.ts: kebijakan keterlambatan lab dengan fallback default (PRD S4 D-06, SRS 6).
 * Murni dan tanpa dependensi Firebase, supaya Dev 2 (presensi/denda) dan Dev 3 (dashboard)
 * memakai aturan fallback yang sama.
 */

import {
    DEFAULT_GRACE_PERIOD_MINUTES,
    DEFAULT_LATE_FINE_AMOUNT,
    MAX_GRACE_PERIOD_MINUTES,
    MAX_LATE_FINE_AMOUNT,
    MIN_GRACE_PERIOD_MINUTES,
    MIN_LATE_FINE_AMOUNT,
    type Laboratory,
} from '@/types';

export interface LabPolicy {
    gracePeriodMinutes: number;
    lateFineAmount: number;
}

export function isValidGracePeriod(value: number): boolean {
    return (
        Number.isInteger(value) &&
        value >= MIN_GRACE_PERIOD_MINUTES &&
        value <= MAX_GRACE_PERIOD_MINUTES
    );
}

export function isValidLateFineAmount(value: number): boolean {
    return (
        Number.isInteger(value) && value >= MIN_LATE_FINE_AMOUNT && value <= MAX_LATE_FINE_AMOUNT
    );
}

/** Nilai kebijakan lab; lab lama atau nilai di luar rentang memakai default (15 menit, Rp10.000). */
export function resolveLabPolicy(
    lab: Pick<Laboratory, 'gracePeriodMinutes' | 'lateFineAmount'> | null | undefined
): LabPolicy {
    const grace = lab?.gracePeriodMinutes;
    const fine = lab?.lateFineAmount;
    return {
        gracePeriodMinutes:
            typeof grace === 'number' && isValidGracePeriod(grace) ? grace : DEFAULT_GRACE_PERIOD_MINUTES,
        lateFineAmount:
            typeof fine === 'number' && isValidLateFineAmount(fine) ? fine : DEFAULT_LATE_FINE_AMOUNT,
    };
}