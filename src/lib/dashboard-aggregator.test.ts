import {
  aggregateDashboard,
  filterManagedLabs,
  getPeriodRange,
  type DashboardAttendance,
  type DashboardFine,
  type DashboardInput,
  type DashboardLab,
  type DashboardMembership,
} from './dashboard-aggregator';
import type { ActivitySession } from './laboratory-activity';

jest.mock('firebase/firestore', () => ({
  Timestamp: class {},
}));

// Selasa, 1 Desember 2026 pukul 09:00 WIB.
const NOW = new Date('2026-12-01T02:00:00Z');

function lab(overrides: Partial<DashboardLab> = {}): DashboardLab {
  return {
    id: 'lab-a',
    name: 'Lab A201',
    building: 'Gedung A',
    floor: '2',
    room: 'A201',
    isActive: true,
    ...overrides,
  };
}

function session(overrides: Partial<ActivitySession> = {}): ActivitySession {
  return {
    id: 's1',
    classId: 'k1',
    title: 'Basis Data',
    date: '2026-12-01',
    startTime: '08:00',
    endTime: '10:00',
    room: 'A201',
    status: 'scheduled',
    laboratoryId: 'lab-a',
    ...overrides,
  };
}

function member(overrides: Partial<DashboardMembership> = {}): DashboardMembership {
  return { laboratoryId: 'lab-a', userId: 'u1', memberRole: 'praktikan', isActive: true, ...overrides };
}

function fine(overrides: Partial<DashboardFine> = {}): DashboardFine {
  return {
    id: 's1_u1',
    userId: 'u1',
    userName: 'Budi',
    userNim: '123',
    sessionId: 's1',
    sessionTitle: 'Basis Data',
    sessionDate: '2026-12-01',
    laboratoryId: 'lab-a',
    amount: 10000,
    status: 'unpaid',
    paidAt: null,
    ...overrides,
  };
}

function input(overrides: Partial<DashboardInput> = {}): DashboardInput {
  return { labs: [lab()], memberships: [], sessions: [], attendance: [], fines: [], ...overrides };
}

describe('getPeriodRange', () => {
  it('hari mengikuti tanggal WIB, bukan UTC', () => {
    // 1 Des 20:00 UTC = 2 Des 03:00 WIB.
    expect(getPeriodRange('day', new Date('2026-12-01T20:00:00Z'))).toEqual({
      start: '2026-12-02',
      end: '2026-12-02',
    });
  });

  it('minggu dimulai Senin dan berakhir Minggu', () => {
    expect(getPeriodRange('week', NOW)).toEqual({ start: '2026-11-30', end: '2026-12-06' });
  });

  it('minggu yang jatuh pada hari Minggu tetap masuk minggu Senin sebelumnya', () => {
    expect(getPeriodRange('week', new Date('2026-12-06T05:00:00Z'))).toEqual({
      start: '2026-11-30',
      end: '2026-12-06',
    });
  });

  it('bulan mencakup tanggal 1 sampai akhir bulan', () => {
    expect(getPeriodRange('month', NOW)).toEqual({ start: '2026-12-01', end: '2026-12-31' });
  });

  it('offset menggeser rentang, termasuk melewati batas tahun', () => {
    expect(getPeriodRange('day', NOW, -1)).toEqual({ start: '2026-11-30', end: '2026-11-30' });
    expect(getPeriodRange('week', NOW, 1)).toEqual({ start: '2026-12-07', end: '2026-12-13' });
    expect(getPeriodRange('month', NOW, 1)).toEqual({ start: '2027-01-01', end: '2027-01-31' });
    expect(getPeriodRange('month', new Date('2026-03-15T00:00:00Z'), -1)).toEqual({
      start: '2026-02-01',
      end: '2026-02-28',
    });
  });
});

describe('aggregateDashboard', () => {
  it('menghitung lab aktif dan praktikan unik yang aktif di lab kelolaan (UAT-DASH-01)', () => {
    const result = aggregateDashboard(
      input({
        labs: [lab(), lab({ id: 'lab-b', name: 'Lab B' }), lab({ id: 'lab-x', isActive: false })],
        memberships: [
          member(),
          member({ laboratoryId: 'lab-b' }), // praktikan sama di dua lab tetap dihitung satu
          member({ userId: 'u2' }),
          member({ userId: 'u3', isActive: false }),
          member({ userId: 'u4', memberRole: 'asprak' }),
          member({ userId: 'u5', laboratoryId: 'lab-lain' }),
          member({ userId: 'u6', laboratoryId: 'lab-x' }),
        ],
      }),
      'day',
      NOW
    );
    expect(result.kpi.labCount).toBe(2);
    expect(result.kpi.praktikanCount).toBe(2);
  });

  it('status lab: berlangsung, akan datang, tidak ada sesi (UAT-DASH-02)', () => {
    const result = aggregateDashboard(
      input({
        labs: [lab(), lab({ id: 'lab-b', name: 'Lab B' }), lab({ id: 'lab-c', name: 'Lab C' })],
        sessions: [
          session({ status: 'open' }),
          session({ id: 's2', laboratoryId: 'lab-b', date: '2026-12-02' }),
        ],
      }),
      'day',
      NOW
    );
    expect(result.labStatuses.map((item) => [item.lab.id, item.status, item.session?.id ?? null])).toEqual([
      ['lab-a', 'ongoing', 's1'],
      ['lab-b', 'upcoming', 's2'],
      ['lab-c', 'none', null],
    ]);
  });

  it('jadwal memisahkan berlangsung dan akan datang sesuai periode (UAT-DASH-03, 06)', () => {
    const data = input({
      sessions: [
        session({ status: 'open' }),
        session({ id: 's2', date: '2026-12-02' }),
        session({ id: 's-lewat', startTime: '07:00', endTime: '07:30' }), // scheduled tapi sudah lewat
      ],
    });
    const harian = aggregateDashboard(data, 'day', NOW);
    expect(harian.schedule.ongoing.map((s) => s.id)).toEqual(['s1']);
    expect(harian.schedule.upcoming).toEqual([]);

    const mingguan = aggregateDashboard(data, 'week', NOW);
    expect(mingguan.schedule.upcoming.map((s) => s.id)).toEqual(['s2']);
    expect(mingguan.kpi.sessions).toEqual({ ongoing: 1, scheduled: 2, closed: 0 });
  });

  it('riwayat kegiatan berisi sesi closed dengan ringkasan kehadiran (UAT-DASH-04)', () => {
    const attendance: DashboardAttendance[] = [
      { sessionId: 's3', attendanceStatus: 'present_on_time' },
      { sessionId: 's3' }, // catatan lama tanpa status dihitung tepat waktu
      { sessionId: 's3', attendanceStatus: 'present_late' },
      { sessionId: 's3', attendanceStatus: 'excused' },
      { sessionId: 's-lain', attendanceStatus: 'present_late' },
    ];
    const result = aggregateDashboard(
      input({
        sessions: [
          session({ id: 's3', status: 'closed', date: '2026-11-30' }),
          session({ id: 's4', status: 'closed', date: '2026-12-01' }),
          session({ id: 's-lama', status: 'closed', date: '2026-11-01' }),
        ],
        attendance,
      }),
      'week',
      NOW
    );
    expect(result.activityHistory.map((item) => item.session.id)).toEqual(['s4', 's3']);
    expect(result.activityHistory[1].attendance).toEqual({ onTime: 2, late: 1, excused: 1 });
    expect(result.kpi.sessions.closed).toBe(2);
  });

  it('keuangan denda menjumlahkan lunas dan belum lunas pada periode (UAT-DASH-05)', () => {
    const result = aggregateDashboard(
      input({
        fines: [
          fine({ status: 'success', paidAt: '2026-12-01T03:00:00Z' }),
          fine({ id: 'f2', status: 'pending' }),
          fine({ id: 'f3', status: 'unpaid', amount: 5000 }),
          fine({ id: 'f4', status: 'failed' }),
          fine({ id: 'f-lama', status: 'success', sessionDate: '2026-11-01' }),
          fine({ id: 'f-lain', status: 'success', laboratoryId: 'lab-lain' }),
        ],
      }),
      'day',
      NOW
    );
    expect(result.finance.items.map((item) => item.id).sort()).toEqual(['f2', 'f3', 'f4', 's1_u1']);
    expect(result.kpi.fines).toEqual({ paidAmount: 10000, unpaidAmount: 15000 });

    const bulanan = aggregateDashboard(
      input({ fines: [fine({ status: 'success' }), fine({ id: 'f-nov', status: 'success', sessionDate: '2026-11-30' })] }),
      'month',
      NOW
    );
    expect(bulanan.kpi.fines.paidAmount).toBe(10000);
  });

  it('mengabaikan sesi di luar lab kelolaan', () => {
    const result = aggregateDashboard(
      input({ sessions: [session({ status: 'open', laboratoryId: 'lab-lain' })] }),
      'day',
      NOW
    );
    expect(result.schedule.ongoing).toEqual([]);
    expect(result.kpi.sessions.ongoing).toBe(0);
  });
});

describe('filterManagedLabs', () => {
  const labs = [
    { id: 'milik', aslabIds: ['aslab-1'], courseId: '' },
    { id: 'matkul', aslabIds: [], courseId: 'c1' },
    { id: 'matkul-nonaktif', aslabIds: [], courseId: 'c2' },
    { id: 'lain', aslabIds: ['aslab-2'], courseId: 'c3' },
  ];
  const courses = [
    { id: 'c1', aslabIds: ['aslab-1'], isActive: true },
    { id: 'c2', aslabIds: ['aslab-1'], isActive: false },
    { id: 'c3', aslabIds: ['aslab-2'], isActive: true },
  ];

  it('Aslab melihat lab miliknya dan lab pada mata kuliah aktif yang ia ampu', () => {
    const result = filterManagedLabs(labs, courses, { id: 'aslab-1', role: 'aslab', isAdmin: false });
    expect(result.map((lab) => lab.id)).toEqual(['milik', 'matkul']);
  });

  it('Admin melihat semua lab; tanpa profil tidak ada lab', () => {
    expect(filterManagedLabs(labs, courses, { id: 'x', role: 'asprak', isAdmin: true })).toHaveLength(4);
    expect(filterManagedLabs(labs, courses, null)).toEqual([]);
  });
});
