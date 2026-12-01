import {
  batasTepatWaktu,
  evaluasiTerhadapBatas,
  evaluateAttendanceLateness,
  statusPresensi,
  tanggalSesi,
  waktuMulaiSesi,
} from './lateness';

describe('tanggalSesi', () => {
  it('string YYYY-MM-DD dipakai apa adanya', () => {
    expect(tanggalSesi('2026-12-01')).toBe('2026-12-01');
  });

  it('Timestamp lama dibaca sebagai tanggal WIB', () => {
    // 30 Nov 20.00 UTC = 1 Des 03.00 WIB
    const ts = { toDate: () => new Date('2026-11-30T20:00:00.000Z') };
    expect(tanggalSesi(ts)).toBe('2026-12-01');
  });

  it('nilai tidak sah menjadi string kosong', () => {
    expect(tanggalSesi('1 Desember')).toBe('');
    expect(tanggalSesi(undefined)).toBe('');
    expect(tanggalSesi(new Date(NaN))).toBe('');
  });
});

describe('waktuMulaiSesi', () => {
  it('membaca tanggal dan jam sebagai WIB', () => {
    expect(waktuMulaiSesi('2026-12-01', '08:00')?.toISOString()).toBe('2026-12-01T01:00:00.000Z');
  });

  it('jam dini hari WIB jatuh di tanggal UTC sebelumnya', () => {
    expect(waktuMulaiSesi('2026-12-01', '06:30')?.toISOString()).toBe('2026-11-30T23:30:00.000Z');
  });

  it.each([
    ['2026-12-1', '08:00'],
    ['2026-12-01', '8:00'],
    ['2026-12-01', '24:00'],
    ['2026-02-31', '08:00'],
    ['', ''],
  ])('menolak format tidak sah %s %s', (tanggal, jam) => {
    expect(waktuMulaiSesi(tanggal, jam)).toBeNull();
  });
});

describe('evaluateAttendanceLateness', () => {
  const mulai = new Date('2026-12-01T01:00:00.000Z'); // 08.00 WIB

  function pada(menit: number, detik = 0) {
    return new Date(mulai.getTime() + menit * 60_000 + detik * 1000);
  }

  it('tepat pada batas grace period masih tepat waktu', () => {
    expect(
      evaluateAttendanceLateness({ sessionStartAt: mulai, recordedAt: pada(10), gracePeriodMinutes: 10 })
    ).toEqual({ status: 'present_on_time', lateMinutes: 0, isLate: false });
  });

  it('menit ke-11 terlambat 1 menit', () => {
    expect(
      evaluateAttendanceLateness({ sessionStartAt: mulai, recordedAt: pada(11), gracePeriodMinutes: 10 })
    ).toEqual({ status: 'present_late', lateMinutes: 1, isLate: true });
  });

  it('lewat satu detik dibulatkan ke atas menjadi 1 menit', () => {
    expect(
      evaluateAttendanceLateness({ sessionStartAt: mulai, recordedAt: pada(10, 1), gracePeriodMinutes: 10 })
        .lateMinutes
    ).toBe(1);
  });

  it('presensi sebelum sesi mulai tetap tepat waktu', () => {
    expect(
      evaluateAttendanceLateness({ sessionStartAt: mulai, recordedAt: pada(-5), gracePeriodMinutes: 0 }).status
    ).toBe('present_on_time');
  });

  it('grace period 0 berarti terlambat sejak lewat jam mulai', () => {
    expect(
      evaluateAttendanceLateness({ sessionStartAt: mulai, recordedAt: pada(0, 30), gracePeriodMinutes: 0 })
    ).toEqual({ status: 'present_late', lateMinutes: 1, isLate: true });
  });

  it('menghitung menit terlambat dari batas, bukan dari jam mulai', () => {
    expect(
      evaluateAttendanceLateness({ sessionStartAt: mulai, recordedAt: pada(45), gracePeriodMinutes: 15 })
        .lateMinutes
    ).toBe(30);
  });
});

describe('batasTepatWaktu dan evaluasiTerhadapBatas', () => {
  it('batas adalah jam mulai ditambah grace period', () => {
    const mulai = new Date('2026-12-01T01:00:00.000Z');
    expect(batasTepatWaktu(mulai, 15).toISOString()).toBe('2026-12-01T01:15:00.000Z');
  });

  it('evaluasi langsung terhadap batas yang tersimpan di sesi', () => {
    const batas = new Date('2026-12-01T01:15:00.000Z');
    expect(evaluasiTerhadapBatas(batas, new Date('2026-12-01T01:22:00.000Z'))).toEqual({
      status: 'present_late',
      lateMinutes: 7,
      isLate: true,
    });
  });
});

describe('statusPresensi', () => {
  it('presensi lama tanpa status dibaca tepat waktu', () => {
    expect(statusPresensi({})).toBe('present_on_time');
    expect(statusPresensi(null)).toBe('present_on_time');
  });

  it('membaca status terlambat dan izin', () => {
    expect(statusPresensi({ attendanceStatus: 'present_late' })).toBe('present_late');
    expect(statusPresensi({ attendanceStatus: 'excused' })).toBe('excused');
  });

  it('nilai asing dibaca tepat waktu', () => {
    expect(statusPresensi({ attendanceStatus: 'hadir' })).toBe('present_on_time');
  });
});
