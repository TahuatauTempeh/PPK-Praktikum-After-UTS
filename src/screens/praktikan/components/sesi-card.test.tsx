import { fireEvent, render } from '@testing-library/react-native';

import type { Session } from '@/types';

import { SesiCard } from './sesi-card';

const SESI: Session = {
  id: 's1',
  title: 'Basis Data - Pertemuan 3',
  course: 'Basis Data',
  date: '2026-12-01',
  time: '08:00 - 10:00',
  room: 'A201',
  assistantId: 'a1',
  status: 'open',
  laboratoryId: 'lab-a',
};

function siapkan(session: Session, record?: Parameters<typeof SesiCard>[0]['record']) {
  const onPress = jest.fn();
  const onPresensi = jest.fn();
  return { onPress, onPresensi, view: render(<SesiCard session={session} record={record} onPress={onPress} onPresensi={onPresensi} />) };
}

describe('<SesiCard />', () => {
  it('menulis Presensi belum dibuka pada sesi terjadwal', async () => {
    const { view } = siapkan({ ...SESI, status: 'scheduled' });
    expect((await view).getByText('Presensi belum dibuka')).toBeTruthy();
  });

  it('tombol Presensi membuka halaman presensi, bukan detail', async () => {
    const { view, onPress, onPresensi } = siapkan(SESI);
    await fireEvent.press((await view).getByText('Presensi'));
    expect(onPresensi).toHaveBeenCalledTimes(1);
    expect(onPress).not.toHaveBeenCalled();
  });

  it('mengetuk isi kartu membuka detail', async () => {
    const { view, onPress, onPresensi } = siapkan({ ...SESI, status: 'closed' });
    await fireEvent.press((await view).getByText('Pertemuan 3'));
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(onPresensi).not.toHaveBeenCalled();
  });
});
