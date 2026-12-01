import {
    buildTemplateCsv,
    BULK_TEMPLATES,
    detectDelimiter,
    parseBulkCsv,
    parseCsv,
} from './csv-bulk';

describe('detectDelimiter (R-04)', () => {
    it('koma untuk CSV standar', () => {
        expect(detectDelimiter('nim,name,email\n1,A,a@x.id')).toBe(',');
    });
    it('titik koma untuk CSV Excel regional Indonesia', () => {
        expect(detectDelimiter('nim;name;email\n1;A;a@x.id')).toBe(';');
    });
    it('mengabaikan pemisah di dalam tanda kutip', () => {
        expect(detectDelimiter('"a;b;c",d,e')).toBe(',');
    });
    it('default koma bila kosong atau seri', () => {
        expect(detectDelimiter('')).toBe(',');
        expect(detectDelimiter('a,b;c')).toBe(',');
    });
    it('melewati BOM dan baris kosong di awal', () => {
        expect(detectDelimiter('﻿\n\nnim;name;email')).toBe(';');
    });
});

describe('parseCsv', () => {
    it('membaca kutip, kutip ganda, dan baris baru di dalam kutip', () => {
        const rows = parseCsv('a,b\n"x, y","He said ""hi"""\n"line1\nline2",z', ',');
        expect(rows).toEqual([
            ['a', 'b'],
            ['x, y', 'He said "hi"'],
            ['line1\nline2', 'z'],
        ]);
    });
    it('menangani CRLF dan membuang baris kosong', () => {
        expect(parseCsv('a,b\r\n\r\n1,2\r\n', ',')).toEqual([
            ['a', 'b'],
            ['1', '2'],
        ]);
    });
    it('menyimpan sel kosong di tengah dan akhir baris', () => {
        expect(parseCsv('a,,c,', ',')).toEqual([['a', '', 'c', '']]);
    });
});

describe('buildTemplateCsv (UAT-ASLAB-03)', () => {
    it('header template laboratorium sesuai PRD', () => {
        expect(buildTemplateCsv('laboratories').trim()).toBe(
            'code,name,building,floor,room,latitude,longitude,radiusMeters,gracePeriodMinutes,lateFineAmount'
        );
        expect(BULK_TEMPLATES.laboratories.fileName).toBe('template_laboratorium.csv');
    });
    it('header template praktikan dan asprak', () => {
        expect(buildTemplateCsv('praktikan').trim()).toBe('nim,name,email');
        expect(buildTemplateCsv('asprak').trim()).toBe('nim,name,email');
        expect(BULK_TEMPLATES.praktikan.fileName).toBe('template_praktikan.csv');
        expect(BULK_TEMPLATES.asprak.fileName).toBe('template_asprak.csv');
    });
    it('template yang diunduh bisa diparse kembali tanpa baris data', () => {
        const result = parseBulkCsv('praktikan', buildTemplateCsv('praktikan'));
        expect(result.ok).toBe(false);
    });
});

describe('parseBulkCsv', () => {
    it('membaca baris praktikan dengan delimiter titik koma', () => {
        const result = parseBulkCsv('praktikan', 'nim;name;email\n2406;Budi;budi@x.id\n2407;Sari;sari@x.id');
        expect(result.ok).toBe(true);
        if (!result.ok) return;
        expect(result.delimiter).toBe(';');
        expect(result.rows).toHaveLength(2);
        expect(result.rows[0]).toMatchObject({
            rowIndex: 1,
            data: { nim: '2406', name: 'Budi', email: 'budi@x.id' },
            decision: 'pending',
        });
    });

    it('header tidak peka huruf besar/kecil, urutan bebas, kolom tambahan diabaikan', () => {
        const result = parseBulkCsv('praktikan', 'Email,EXTRA,NIM,Name\nb@x.id,zzz,2406,Budi');
        expect(result.ok).toBe(true);
        if (!result.ok) return;
        expect(result.rows[0].data).toEqual({ nim: '2406', name: 'Budi', email: 'b@x.id' });
    });

    it('CSV_EMPTY_OR_INVALID bila kolom template kurang atau berkas kosong', () => {
        expect(parseBulkCsv('praktikan', 'nim,name\n1,A')).toMatchObject({ ok: false, code: 'CSV_EMPTY_OR_INVALID' });
        expect(parseBulkCsv('laboratories', '')).toMatchObject({ ok: false });
        expect(parseBulkCsv('laboratories', 'foo,bar\n1,2')).toMatchObject({ ok: false });
    });

    it('sel yang hilang di akhir baris menjadi teks kosong', () => {
        const result = parseBulkCsv(
            'laboratories',
            'code,name,building,floor,room,latitude,longitude,radiusMeters,gracePeriodMinutes,lateFineAmount\nL1,Lab 1,Gedung A,,A1,-7.05,110.43'
        );
        expect(result.ok).toBe(true);
        if (!result.ok) return;
        expect(result.rows[0].data).toMatchObject({ code: 'L1', radiusMeters: '', gracePeriodMinutes: '' });
    });
});