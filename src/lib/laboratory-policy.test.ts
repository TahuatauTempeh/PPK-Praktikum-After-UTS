import {
    isValidGracePeriod,
    isValidLateFineAmount,
    resolveLabPolicy,
} from './laboratory-policy';

describe('laboratory-policy', () => {
    it('memakai nilai lab yang valid, termasuk grace 0', () => {
        expect(resolveLabPolicy({ gracePeriodMinutes: 0, lateFineAmount: 25_000 })).toEqual({
            gracePeriodMinutes: 0,
            lateFineAmount: 25_000,
        });
    });

    it('default untuk lab lama atau nilai di luar rentang', () => {
        const def = { gracePeriodMinutes: 15, lateFineAmount: 10_000 };
        expect(resolveLabPolicy(undefined)).toEqual(def);
        expect(resolveLabPolicy({})).toEqual(def);
        expect(resolveLabPolicy({ gracePeriodMinutes: 121, lateFineAmount: 999 })).toEqual(def);
    });

    it('batas rentang', () => {
        expect(isValidGracePeriod(0)).toBe(true);
        expect(isValidGracePeriod(120)).toBe(true);
        expect(isValidGracePeriod(-1)).toBe(false);
        expect(isValidGracePeriod(1.5)).toBe(false);
        expect(isValidLateFineAmount(1_000)).toBe(true);
        expect(isValidLateFineAmount(500_000)).toBe(true);
        expect(isValidLateFineAmount(999)).toBe(false);
        expect(isValidLateFineAmount(500_001)).toBe(false);
    });
});