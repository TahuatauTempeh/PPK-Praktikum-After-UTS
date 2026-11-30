import {
    getLaboratoryFieldErrors,
    parseCoordinate,
    parseWholeNumber,
    validateLaboratoryInput,
} from './laboratory-validation';

const VALID = {
    name: 'Lab A201',
    code: 'LAB-A',
    building: 'Gedung A',
    floor: 'Lantai 2',
    room: 'A201',
    latitude: -7.0519,
    longitude: 110.4383,
    radiusMeters: 100,
    description: 'Lab utama',
};

describe('getLaboratoryFieldErrors', () => {
    it('menerima input valid', () => {
        expect(getLaboratoryFieldErrors(VALID)).toEqual({});
    });

    it('UAT-LAB-02: menolak latitude -120, longitude 200, dan radius 5', () => {
        const errors = getLaboratoryFieldErrors({
            ...VALID,
            latitude: -120,
            longitude: 200,
            radiusMeters: 5,
        });
        expect(Object.keys(errors).sort()).toEqual(['latitude', 'longitude', 'radiusMeters']);
    });

    it('menolak field wajib yang kosong dan teks terlalu panjang', () => {
        const errors = getLaboratoryFieldErrors({
            ...VALID,
            name: '   ',
            code: 'X'.repeat(21),
            description: 'D'.repeat(201),
        });
        expect(errors.name).toBe('Nama wajib diisi.');
        expect(errors.code).toBe('Kode maksimal 20 karakter.');
        expect(errors.description).toBe('Deskripsi maksimal 200 karakter.');
    });

    it('lantai dan deskripsi boleh kosong', () => {
        expect(getLaboratoryFieldErrors({ ...VALID, floor: '', description: '' })).toEqual({});
    });

    it('menolak koordinat NaN dari teks kosong', () => {
        const errors = getLaboratoryFieldErrors({ ...VALID, latitude: parseCoordinate('') });
        expect(errors.latitude).toBeDefined();
    });
});

describe('validateLaboratoryInput', () => {
    it('melempar pesan field pertama yang gagal', () => {
        expect(() => validateLaboratoryInput({ ...VALID, name: '' })).toThrow('Nama wajib diisi.');
    });

    it('mengembalikan input yang sudah di-trim', () => {
        expect(validateLaboratoryInput({ ...VALID, name: '  Lab A201  ' }).name).toBe('Lab A201');
    });
});

describe('parseCoordinate', () => {
    it('menerima koma desimal', () => {
        expect(parseCoordinate('-7,0519')).toBeCloseTo(-7.0519, 6);
    });
    it('teks kosong menjadi NaN', () => {
        expect(parseCoordinate('  ')).toBeNaN();
    });
    it('teks bukan angka menjadi NaN', () => {
        expect(parseCoordinate('abc')).toBeNaN();
    });
});

describe('Sprint 4: mata kuliah, grace period, denda', () => {
    it('lab baru wajib punya mata kuliah, lab lama tidak', () => {
        expect(getLaboratoryFieldErrors(VALID, { requireCourse: true }).courseId).toBe('Pilih mata kuliah.');
        expect(getLaboratoryFieldErrors({ ...VALID, courseId: 'c1' }, { requireCourse: true })).toEqual({});
        expect(getLaboratoryFieldErrors(VALID)).toEqual({});
    });

    it('menerima batas grace period 0 dan 120, menolak di luar rentang', () => {
        expect(getLaboratoryFieldErrors({ ...VALID, gracePeriodMinutes: 0 })).toEqual({});
        expect(getLaboratoryFieldErrors({ ...VALID, gracePeriodMinutes: 120 })).toEqual({});
        expect(getLaboratoryFieldErrors({ ...VALID, gracePeriodMinutes: -1 }).gracePeriodMinutes).toBeDefined();
        expect(getLaboratoryFieldErrors({ ...VALID, gracePeriodMinutes: 121 }).gracePeriodMinutes).toBeDefined();
        expect(getLaboratoryFieldErrors({ ...VALID, gracePeriodMinutes: Number.NaN }).gracePeriodMinutes).toBeDefined();
    });

    it('menerima denda Rp1.000 sampai Rp500.000, menolak di luar rentang', () => {
        expect(getLaboratoryFieldErrors({ ...VALID, lateFineAmount: 1000 })).toEqual({});
        expect(getLaboratoryFieldErrors({ ...VALID, lateFineAmount: 500000 })).toEqual({});
        expect(getLaboratoryFieldErrors({ ...VALID, lateFineAmount: 999 }).lateFineAmount).toBeDefined();
        expect(getLaboratoryFieldErrors({ ...VALID, lateFineAmount: 500001 }).lateFineAmount).toBeDefined();
    });

    it('validateLaboratoryInput mengisi default 15 menit dan Rp10.000 bila kosong', () => {
        const clean = validateLaboratoryInput(VALID);
        expect(clean.gracePeriodMinutes).toBe(15);
        expect(clean.lateFineAmount).toBe(10000);
        expect(clean.courseId).toBe('');
    });

    it('validateLaboratoryInput mempertahankan nilai yang diisi (grace 0 tidak jadi default)', () => {
        const clean = validateLaboratoryInput({
            ...VALID,
            courseId: ' c1 ',
            gracePeriodMinutes: 0,
            lateFineAmount: 25000,
        });
        expect(clean).toMatchObject({ courseId: 'c1', gracePeriodMinutes: 0, lateFineAmount: 25000 });
    });
});

describe('parseWholeNumber', () => {
    it('membaca bilangan bulat dengan pemisah ribuan', () => {
        expect(parseWholeNumber('10')).toBe(10);
        expect(parseWholeNumber('10.000')).toBe(10000);
        expect(parseWholeNumber(' 25 000 ')).toBe(25000);
    });
    it('menolak kosong, huruf, dan desimal negatif', () => {
        expect(parseWholeNumber('')).toBeNaN();
        expect(parseWholeNumber('abc')).toBeNaN();
        expect(parseWholeNumber('-5')).toBeNaN();
    });
});