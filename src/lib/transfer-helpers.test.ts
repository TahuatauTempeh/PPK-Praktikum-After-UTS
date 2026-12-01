import { membershipId, splitByTargetMembership, TRANSFER_SAME_LAB, validateTransfer } from './transfer-helpers';

describe('validateTransfer (UAT-ASLAB-09)', () => {
    it('menolak lab asal sama dengan tujuan', () => {
        expect(validateTransfer('a', 'a', 1)).toMatchObject({ ok: false, code: TRANSFER_SAME_LAB });
    });
    it('menolak bila lab belum dipilih atau tidak ada anggota terpilih', () => {
        expect(validateTransfer('', 'b', 1)).toMatchObject({ ok: false });
        expect(validateTransfer('a', '', 1)).toMatchObject({ ok: false });
        expect(validateTransfer('a', 'b', 0)).toMatchObject({ ok: false });
    });
    it('menerima pemindahan yang sah', () => {
        expect(validateTransfer('a', 'b', 2)).toEqual({ ok: true });
    });
});

describe('helpers', () => {
    it('id keanggotaan {lab}_{user}', () => {
        expect(membershipId('labA', 'u1')).toBe('labA_u1');
    });
    it('memisahkan anggota yang sudah ada di lab tujuan', () => {
        const result = splitByTargetMembership([{ userId: 'u1' }, { userId: 'u2' }], new Set(['u2']));
        expect(result.movable).toEqual([{ userId: 'u1' }]);
        expect(result.alreadyInTarget).toEqual([{ userId: 'u2' }]);
    });
});