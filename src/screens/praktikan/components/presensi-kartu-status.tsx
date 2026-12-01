/**
 * Kartu status presensi (PRD 7.1, 8.2, FR-ATT-06, FR-ATT-07, FR-ATT-11).
 * Sukses hanya tampil dari respons server atau listener, tidak pernah optimistis (BR-12).
 */

import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { formatRupiah } from '@/lib/fine-service';
import type { SessionStatus } from '@/types';
import { formatMeter, type CatatanPresensi, type StatusKirim } from '@/screens/praktikan/presensi-model';
import { typography, useTheme } from '@/theme';

interface Props {
  status: SessionStatus;
  catatan: CatatanPresensi | null;
  kirim: StatusKirim;
  laboratorium: string | null;
  /** Sprint 4: "HH.mm" WIB, null bila sesi belum dibuka atau sesi lama */
  batasTepatWaktu?: string | null;
  /** Sprint 4: nominal denda terlambat dari snapshot sesi */
  dendaTerlambat?: number | null;
}

/** Pesan keterlambatan (PRD S4 7.4). Status kehadiran tidak berubah walau denda dibayar. */
function pesanTerlambat(lateMinutes: number, denda: number | null | undefined, baru: boolean): string {
  const nominal = typeof denda === 'number' ? ` sebesar ${formatRupiah(denda)}` : '';
  return baru
    ? `Terlambat ${lateMinutes} menit. Tagihan denda${nominal} dibuat.`
    : `Terlambat ${lateMinutes} menit. Tagihan denda${nominal} tercatat.`;
}

type Bentuk = 'aksen' | 'sukses' | 'netral';

export function PresensiKartuStatus({
  status,
  catatan,
  kirim,
  laboratorium,
  batasTepatWaktu = null,
  dendaTerlambat = null,
}: Props) {
  const theme = useTheme();
  const lab = laboratorium ?? 'laboratorium';

  let bentuk: Bentuk;
  let judul: string;
  let jam: string | null = null;
  let keterangan: string;
  let ketepatan: string | null = null;
  let terlambat: string | null = null;

  if (kirim.tahap === 'berhasil') {
    bentuk = 'sukses';
    judul = 'Presensi berhasil';
    jam = kirim.jam;
    keterangan = `Tercatat pukul ${kirim.jam} WIB · ${formatMeter(kirim.distanceMeters)} dari ${lab}`;
    if (kirim.status === 'present_late') terlambat = pesanTerlambat(kirim.lateMinutes, kirim.denda ?? dendaTerlambat, true);
    else ketepatan = 'Tepat waktu';
  } else if (catatan?.status === 'excused') {
    bentuk = 'netral';
    judul = 'Izin disetujui';
    keterangan = 'Kamu tercatat izin (tidak hadir) di sesi ini dan bebas denda.';
  } else if (catatan) {
    bentuk = 'sukses';
    judul = 'Sudah presensi';
    jam = catatan.jam;
    keterangan =
      catatan.adaBuktiLokasi && catatan.distanceMeters !== null
        ? `Tercatat ${formatMeter(catatan.distanceMeters)} dari ${lab}`
        : 'Presensi lama, tanpa bukti lokasi';
    if (catatan.status === 'present_late') terlambat = pesanTerlambat(catatan.lateMinutes, dendaTerlambat, false);
    else ketepatan = 'Tepat waktu';
  } else if (status === 'closed') {
    bentuk = 'netral';
    judul = 'Tidak ada presensi';
    keterangan = 'Sesi sudah ditutup. Presensi tidak dapat dilakukan.';
  } else if (status === 'scheduled') {
    bentuk = 'netral';
    judul = 'Belum presensi';
    keterangan = 'Presensi bisa dilakukan setelah asisten membuka sesi.';
  } else {
    bentuk = 'aksen';
    judul = 'Belum presensi';
    keterangan = 'Kehadiran tercatat setelah lokasi kamu terverifikasi dan kamu mengonfirmasi.';
  }

  const warnaJudul =
    bentuk === 'aksen' ? theme.colors.onPrimary : bentuk === 'sukses' ? theme.colors.success : theme.colors.textPrimary;
  const warnaTeks = bentuk === 'aksen' ? theme.colors.onPrimary : theme.colors.textSecondary;

  return (
    <>
      <View
        style={[
          styles.kapsul,
          bentuk === 'aksen' && { backgroundColor: theme.colors.primaryFill },
          bentuk === 'sukses' && { backgroundColor: theme.colors.successSoft },
          bentuk === 'netral' && {
            backgroundColor: theme.colors.glassCard,
            borderWidth: 1,
            borderColor: theme.colors.glassBorder,
          },
        ]}
      >
        <Text style={[typography.caption, { color: warnaTeks }]}>Presensi kamu</Text>
        <Text accessibilityRole="header" style={[typography.sectionTitle, { color: warnaJudul }]}>
          {judul}
        </Text>
        {jam ? <Text style={[typography.timeDisplay, { color: theme.colors.success }]}>{jam} WIB</Text> : null}
        {ketepatan ? (
          <Text testID="presensi-tepat-waktu" style={[typography.label, { color: theme.colors.success }]}>
            {ketepatan}
          </Text>
        ) : null}
        <Text style={[typography.body, { color: warnaTeks }]}>{keterangan}</Text>
        {bentuk === 'aksen' && batasTepatWaktu ? (
          <Text testID="presensi-batas-tepat-waktu" style={[typography.label, { color: warnaTeks }]}>
            Batas tepat waktu {batasTepatWaktu} WIB
          </Text>
        ) : null}
      </View>

      {terlambat ? (
        <View testID="presensi-terlambat" style={[styles.notice, { backgroundColor: theme.colors.errorSoft }]}>
          <Text style={[typography.label, { color: theme.colors.error }]}>Hadir terlambat</Text>
          <Text style={[typography.body, { color: theme.colors.error }]}>{terlambat}</Text>
        </View>
      ) : null}

      {kirim.tahap === 'gagal' ? (
        <View accessibilityRole="alert" style={[styles.notice, { backgroundColor: theme.colors.errorSoft }]}>
          <Text style={[typography.label, { color: theme.colors.error }]}>Presensi tidak tercatat</Text>
          <Text style={[typography.body, { color: theme.colors.error }]}>{kirim.pesan}</Text>
        </View>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  kapsul: { borderRadius: 24, padding: 18, gap: 4 },
  notice: { borderRadius: 16, padding: 14, gap: 4 },
});
