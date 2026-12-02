import { LABEL_STATUS, labelStatus, ringkasPresensi } from './ringkasan-presensi';

const PESERTA = [
  { userId: 'p1', userName: 'Ayu' },
  { userId: 'p2', userName: 'Bima' },
  { userId: 'p3', userName: 'Citra' },
  { userId: 'p4', userName: 'Dewi' },
];

describe('ringkasPresensi', () => {
  it('membagi roster menjadi tepat waktu, terlambat, izin, dan belum hadir', () => {
    const hasil = ringkasPresensi(
      [
        { id: 's1_p1', userId: 'p1', userName: 'Ayu', attendanceStatus: 'present_on_time' },
        { id: 's1_p2', userId: 'p2', userName: 'Bima', attendanceStatus: 'present_late', lateMinutes: 7, fineId: 's1_p2' },
        { id: 's1_p3', userId: 'p3', userName: 'Citra', attendanceStatus: 'excused', fineId: null },
      ],
      PESERTA
    );

    expect(hasil).toMatchObject({ tepatWaktu: 1, terlambat: 1, izin: 1, belumHadir: 1, total: 4, hadir: 2 });
    expect(hasil.baris.map((b) => [b.userId, b.status])).toEqual([
      ['p2', 'present_late'],
      ['p1', 'present_on_time'],
      ['p3', 'excused'],
      ['p4', 'belum'],
    ]);
    expect(hasil.baris[0]).toMatchObject({ lateMinutes: 7, fineId: 's1_p2' });
  });

  it('izin tidak dihitung hadir', () => {
    const hasil = ringkasPresensi(
      [{ id: 's1_p3', userId: 'p3', userName: 'Citra', attendanceStatus: 'excused' }],
      PESERTA
    );
    expect(hasil.hadir).toBe(0);
    expect(hasil.izin).toBe(1);
  });

  it('presensi lama tanpa status dihitung tepat waktu', () => {
    const hasil = ringkasPresensi([{ id: 's1_p1', userId: 'p1', userName: 'Ayu' }], PESERTA);
    expect(hasil.tepatWaktu).toBe(1);
  });

  it('pencatat presensi di luar roster tetap ikut dihitung', () => {
    const hasil = ringkasPresensi([{ id: 's1_x', userId: 'x', userName: 'Tamu', attendanceStatus: 'present_on_time' }], []);
    expect(hasil).toMatchObject({ total: 1, tepatWaktu: 1, belumHadir: 0 });
  });

  it('setiap status punya label teks', () => {
    expect(LABEL_STATUS).toEqual({
      present_on_time: 'Tepat Waktu',
      present_late: 'Terlambat',
      excused: 'Izin (Bebas Denda)',
      belum: 'Belum Hadir',
    });
  });

  it('belum presensi menjadi Tidak Hadir setelah sesi ditutup', () => {
    expect(labelStatus('belum', false)).toBe('Belum Hadir');
    expect(labelStatus('belum', true)).toBe('Tidak Hadir');
    expect(labelStatus('present_late', true)).toBe('Terlambat');
    expect(labelStatus('excused', true)).toBe('Izin (Bebas Denda)');
  });
});
