import { parseBulkCsv, type PersonRowData } from './csv-bulk';
import {
    buildUserIndex,
    canAccept,
    emptyRowData,
    evaluateRows,
    labRowToInput,
    resolveMatch,
    rowStatus,
    stagingReducer,
    summarizeRows,
    type StagingRow,
} from './bulk-staging';
import type { UserProfile } from '@/types';

const LAB_HEADER = 'code,name,building,floor,room,latitude,longitude,radiusMeters,gracePeriodMinutes,lateFineAmount';

function labRows(lines: string[]): StagingRow[] {
    const result = parseBulkCsv('laboratories', [LAB_HEADER, ...lines].join('\n'));
    if (!result.ok) throw new Error('parse gagal');
    return result.rows;
}

function user(id: string, over: Partial<UserProfile> = {}): UserProfile {
    return {
        id,
        name: `User ${id}`,
        nim: `NIM-${id}`,
        email: `${id}@test.local`,
        role: 'praktikan',
        isAdmin: false,
        createdAt: null,
        updatedAt: null,
        ...over,
    };
}

describe('evaluateRows: laboratorium (UAT-ASLAB-04)', () => {
    const rows = evaluateRows(
        'laboratories',
        labRows([
            'A201,Lab A201,Gedung A,2,A201,-7.05,110.43,100,10,10000', // valid
            'B102,Lab B102,Gedung B,1,B102,-7.06,110.44,,15,15000', // radius kosong
            'A201,Lab Dobel,Gedung A,2,A202,-7.05,110.43,100,10,10000', // duplikat kode
            'C1,Lab C,Gedung C,1,C1,-120,110.43,100,,', // latitude di luar rentang
        ])
    );

    it('baris valid bisa di-Accept', () => {
        expect(rowStatus(rows[0])).toBe('valid');
        expect(canAccept(rows[0])).toBe(true);
    });

    it('radius kosong: incomplete dan tidak bisa di-Accept', () => {
        expect(rows[1].missingFields).toEqual(['radiusMeters']);
        expect(rowStatus(rows[1])).toBe('incomplete');
        expect(canAccept(rows[1])).toBe(false);
    });

    it('kode duplikat dalam berkas ditandai pada baris kedua', () => {
        expect(rows[0].validationErrors).toEqual([]);
        expect(rows[2].validationErrors.join(' ')).toContain('Duplikat dengan baris 1');
        expect(rowStatus(rows[2])).toBe('error');
    });

    it('latitude -120 ditolak; grace dan denda kosong boleh (default)', () => {
        expect(rows[3].validationErrors.join(' ')).toContain('Latitude');
        const ok = evaluateRows('laboratories', labRows(['D1,Lab D,Gedung D,,D1,-7.1,110.4,100,,']));
        expect(canAccept(ok[0])).toBe(true);
    });

    it('kode yang sudah ada pada mata kuliah ditolak', () => {
        const result = evaluateRows(
            'laboratories',
            labRows(['A201,Lab A201,Gedung A,2,A201,-7.05,110.43,100,10,10000']),
            { existingLabCodes: new Set(['a201']) }
        );
        expect(result[0].validationErrors.join(' ')).toContain('sudah dipakai');
    });
});

describe('evaluateRows: praktikan dan asprak (A-06)', () => {
    const users = [
        user('p1'),
        user('p2', { nim: '2406002', email: 'p2@test.local' }),
        user('a1', { role: 'asprak' }),
        user('legacy', { role: 'asprak' }),
    ];
    const userIndex = buildUserIndex(users);

    function personRows(kind: 'praktikan' | 'asprak', lines: string[]) {
        const result = parseBulkCsv(kind, ['nim,name,email', ...lines].join('\n'));
        if (!result.ok) throw new Error('parse gagal');
        return result.rows;
    }

    it('mencocokkan lewat email dahulu, lalu NIM', () => {
        const byEmail: PersonRowData = { nim: 'SALAH', name: 'X', email: 'P1@test.local' };
        expect(resolveMatch(byEmail, userIndex)?.id).toBe('p1');
        const byNim: PersonRowData = { nim: '2406002', name: 'X', email: 'tidak@ada.id' };
        expect(resolveMatch(byNim, userIndex)?.id).toBe('p2');
        expect(resolveMatch({ nim: '9', name: 'X', email: 'z@z.id' }, userIndex)).toBeNull();
        expect(resolveMatch(byEmail, null)).toBeNull();
    });

    it('akun tidak ditemukan: baris diblokir dan tidak bisa di-Accept', () => {
        const rows = evaluateRows('praktikan', personRows('praktikan', ['999,Hantu,hantu@x.id']), { userIndex });
        expect(rows[0].validationErrors[0]).toContain('Akun tidak ditemukan');
        expect(canAccept(rows[0])).toBe(false);
        const after = stagingReducer('praktikan', rows, { type: 'accept', rowIndex: 1 }, { userIndex });
        expect(after[0].decision).toBe('pending');
    });

    it('akun cocok dan berperan benar bisa di-Accept', () => {
        const rows = evaluateRows('praktikan', personRows('praktikan', ['NIM-p1,Budi,p1@test.local']), { userIndex });
        expect(canAccept(rows[0])).toBe(true);
        const asprak = evaluateRows('asprak', personRows('asprak', ['NIM-a1,Rina,a1@test.local']), { userIndex });
        expect(canAccept(asprak[0])).toBe(true);
    });

    it('peran akun harus sesuai alur: praktikan tidak masuk ke Bulk Asprak dan sebaliknya', () => {
        const asAsprak = evaluateRows('asprak', personRows('asprak', ['NIM-p1,Budi,p1@test.local']), { userIndex });
        expect(asAsprak[0].validationErrors.join(' ')).toContain('bukan asprak');
        const asPraktikan = evaluateRows('praktikan', personRows('praktikan', ['NIM-a1,Rina,a1@test.local']), {
            userIndex,
        });
        expect(asPraktikan[0].validationErrors.join(' ')).toContain('bukan praktikan');
    });

    it('menolak yang sudah menjadi anggota lab dan duplikat akun dalam berkas', () => {
        const member = evaluateRows('praktikan', personRows('praktikan', ['NIM-p1,Budi,p1@test.local']), {
            userIndex,
            memberUserIds: new Set(['p1']),
        });
        expect(member[0].validationErrors.join(' ')).toContain('sudah menjadi anggota');

        const dup = evaluateRows(
            'praktikan',
            personRows('praktikan', ['NIM-p1,Budi,p1@test.local', 'x,Budi Lagi,p1@test.local']),
            { userIndex }
        );
        expect(dup[1].validationErrors.join(' ')).toContain('Duplikat dengan baris 1');
    });

    it('email salah format dan kolom kosong ditandai', () => {
        const rows = evaluateRows('praktikan', personRows('praktikan', ['1,Budi,bukan-email', ',Sari,s@x.id']), {
            userIndex,
        });
        expect(rows[0].validationErrors).toContain('Format email tidak valid.');
        expect(rows[1].missingFields).toEqual(['nim']);
    });
});

describe('stagingReducer (UAT-ASLAB-05)', () => {
    const base = evaluateRows(
        'laboratories',
        labRows([
            'A201,Lab A201,Gedung A,2,A201,-7.05,110.43,100,10,10000',
            'B102,Lab B102,Gedung B,1,B102,-7.06,110.44,,15,15000',
            'C1,Lab C,Gedung C,1,C1,-7.1,110.5,100,,',
        ])
    );

    it('Accept hanya berlaku untuk baris lengkap', () => {
        const a = stagingReducer('laboratories', base, { type: 'accept', rowIndex: 2 });
        expect(a[1].decision).toBe('pending');
        const b = stagingReducer('laboratories', base, { type: 'accept', rowIndex: 1 });
        expect(b[0].decision).toBe('accepted');
    });

    it('edit mengisi kolom kosong lalu baris bisa di-Accept', () => {
        const edited = stagingReducer('laboratories', base, {
            type: 'edit',
            rowIndex: 2,
            field: 'radiusMeters',
            value: '80',
        });
        expect(edited[1].missingFields).toEqual([]);
        const accepted = stagingReducer('laboratories', edited, { type: 'accept', rowIndex: 2 });
        expect(accepted[1].decision).toBe('accepted');
    });

    it('mengedit baris yang sudah accepted mengembalikannya ke pending', () => {
        const accepted = stagingReducer('laboratories', base, { type: 'accept', rowIndex: 1 });
        const edited = stagingReducer('laboratories', accepted, {
            type: 'edit',
            rowIndex: 1,
            field: 'name',
            value: 'Nama Baru',
        });
        expect(edited[0].decision).toBe('pending');
    });

    it('Deny melewati baris, ringkasan menghitung benar', () => {
        let rows = stagingReducer('laboratories', base, { type: 'accept', rowIndex: 1 });
        rows = stagingReducer('laboratories', rows, { type: 'deny', rowIndex: 3 });
        expect(summarizeRows(rows)).toEqual({ total: 3, accepted: 1, denied: 1, needsCompletion: 1 });
    });

    it('acceptAllValid hanya menerima yang pending dan sah', () => {
        const rows = stagingReducer('laboratories', base, { type: 'acceptAllValid' });
        expect(rows.map(row => row.decision)).toEqual(['accepted', 'pending', 'accepted']);
    });

    it('reopen mengembalikan baris denied ke pending', () => {
        let rows = stagingReducer('laboratories', base, { type: 'deny', rowIndex: 1 });
        rows = stagingReducer('laboratories', rows, { type: 'reopen', rowIndex: 1 });
        expect(rows[0].decision).toBe('pending');
    });

    it('addRow menambah baris kosong untuk single insert', () => {
        const rows = stagingReducer('praktikan', [], { type: 'addRow' });
        expect(rows).toHaveLength(1);
        expect(rows[0].rowIndex).toBe(1);
        expect(rows[0].missingFields).toEqual(['nim', 'name', 'email']);
        expect(emptyRowData('praktikan')).toEqual({ nim: '', name: '', email: '' });
    });
});

describe('labRowToInput', () => {
    it('mengisi default grace 15 dan denda Rp10.000 bila kolom kosong', () => {
        const [row] = labRows(['C1,Lab C,Gedung C,,C1,-7.1,110.5,100,,']);
        const input = labRowToInput(row.data as never, 'course-1');
        expect(input).toMatchObject({
            code: 'C1',
            courseId: 'course-1',
            radiusMeters: 100,
            gracePeriodMinutes: 15,
            lateFineAmount: 10000,
            floor: '',
        });
    });

    it('membaca nilai yang diisi, termasuk grace 0 dan denda berformat ribuan', () => {
        const [row] = labRows(['C1,Lab C,Gedung C,2,C1,"-7,1",110.5,100,0,"25.000"']);
        const input = labRowToInput(row.data as never, 'c');
        expect(input.gracePeriodMinutes).toBe(0);
        expect(input.lateFineAmount).toBe(25000);
        expect(input.latitude).toBeCloseTo(-7.1, 5);
    });
});