import { toDashboardFine, toDashboardMembership } from './dashboard-service';

jest.mock('firebase/firestore', () => ({}));
jest.mock('@/lib/firebase/firestore', () => ({ COLLECTIONS: {}, getDb: jest.fn() }));

describe('toDashboardMembership', () => {
  it('membaca keanggotaan valid dan menganggap isActive kosong sebagai aktif', () => {
    expect(toDashboardMembership({ laboratoryId: 'lab-a', userId: 'u1', memberRole: 'praktikan' })).toEqual({
      laboratoryId: 'lab-a',
      userId: 'u1',
      memberRole: 'praktikan',
      isActive: true,
    });
  });

  it('menolak dokumen tanpa lab, user, atau peran yang dikenal', () => {
    expect(toDashboardMembership({ userId: 'u1', memberRole: 'praktikan' })).toBeNull();
    expect(toDashboardMembership({ laboratoryId: 'lab-a', userId: 'u1', memberRole: 'dosen' })).toBeNull();
  });
});

describe('toDashboardFine', () => {
  it('memberi nilai aman untuk field yang hilang atau rusak', () => {
    expect(toDashboardFine('f1', { amount: 'banyak', status: 'aneh' })).toMatchObject({
      id: 'f1',
      amount: 0,
      status: 'unpaid',
      sessionDate: '',
      paidAt: null,
    });
  });
});
