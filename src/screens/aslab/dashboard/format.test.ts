import { formatPaidAt, formatPeriodRange, formatRupiah } from './format';

jest.mock('firebase/firestore', () => ({ Timestamp: class {} }));

it('memformat rupiah tanpa desimal', () => {
  expect(formatRupiah(10000)).toBe('Rp10.000');
  expect(formatRupiah(0)).toBe('Rp0');
});

it('memformat label periode', () => {
  expect(formatPeriodRange({ start: '2026-12-01', end: '2026-12-31' }, 'month')).toBe('Desember 2026');
  expect(formatPeriodRange({ start: '2026-12-01', end: '2026-12-01' }, 'day')).toBe('1 Des 2026');
  expect(formatPeriodRange({ start: '2026-11-30', end: '2026-12-06' }, 'week')).toBe('30 Nov 2026 – 6 Des 2026');
});

it('memformat waktu bayar dalam WIB atau tanda pisah', () => {
  expect(formatPaidAt(null)).toBe('–');
  expect(formatPaidAt('2026-12-01T03:05:00Z')).toMatch(/1 Des 2026.*10[.:]05/);
});
