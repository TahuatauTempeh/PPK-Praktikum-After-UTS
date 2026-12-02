import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { ErrorState } from '@/components/ErrorState';
import { useAuth } from '@/context/auth-context';
import { listenAllEnrollments } from '@/lib/enrollment-service';
import { formatRupiah, listenSessionFines } from '@/lib/fine-service';
import { tanggalSesi } from '@/lib/lateness';
import { toIsoString } from '@/lib/praktikum-helpers';
import { bolehKelolaSesi } from '@/lib/session-actions';
import { useSessionManage } from '@/lib/useSessionFirestore';
import { AssistantScreen } from '@/screens/asisten/components/assistant-screen';
import { AssistantText } from '@/screens/asisten/components/assistant-text';
import { ScheduleIcon } from '@/screens/asisten/components/schedule-icon';
import { SessionConfirmation } from '@/screens/asisten/components/session-confirmation';
import { formatAttendanceTime, formatSessionDate } from '@/screens/asisten/session-format';
import { formatJamWIB } from '@/screens/praktikan/format';
import { tokens, useTheme, useThemedStyles, type Theme } from '@/theme';
import type { Enrollment, Fine } from '@/types';

import { labelStatus, ringkasPresensi, type BarisPresensi } from './ringkasan-presensi';
import { StatusPresensiBadge } from './status-presensi-badge';

type Props = { sessionId: string; onBack: () => void };

const LABEL_SESI = { scheduled: 'Belum dibuka', open: 'Dibuka', closed: 'Ditutup' } as const;

/** Keterangan di kanan baris presensi: jam masuk, atau menit terlambat beserta dendanya. */
function keterangan(
  baris: BarisPresensi,
  denda: Map<string, Fine>,
  nominalSesi: number | undefined,
  sesiDitutup: boolean
): string {
  if (baris.status === 'belum') return sesiDitutup ? 'Tidak presensi sampai sesi ditutup' : 'Belum presensi';
  if (baris.status === 'excused') return 'Tidak hadir, bebas denda';
  const iso = toIsoString(baris.recordedAt);
  const jam = iso ? formatAttendanceTime(iso) : 'Menunggu server';
  if (baris.status === 'present_on_time') return jam;
  const tagihan = baris.fineId ? denda.get(baris.fineId) : undefined;
  const nominal = tagihan?.amount ?? nominalSesi;
  const bagianDenda = typeof nominal === 'number' ? ` · Denda ${formatRupiah(nominal)}` : '';
  return `${jam} · Terlambat ${baris.lateMinutes} menit${bagianDenda}`;
}

/** Detail sesi Asprak: buka/tutup realtime dan presensi empat status (PRD S4 7.3, 8.4). */
export default function SesiDetailScreen({ sessionId, onBack }: Props) {
  const theme = useTheme();
  const styles = useThemedStyles(gaya);
  const { profile } = useAuth();
  const { session, loading, attendanceRecords, openSession, closeSession } = useSessionManage(sessionId);
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [fines, setFines] = useState<Fine[]>([]);
  const [konfirmasi, setKonfirmasi] = useState<'open' | 'close' | null>(null);
  const [memproses, setMemproses] = useState(false);
  const [pesan, setPesan] = useState('');

  useEffect(() => listenAllEnrollments(setEnrollments), []);
  useEffect(() => listenSessionFines(sessionId, setFines, () => setFines([])), [sessionId]);

  const ringkasan = useMemo(() => {
    const peserta = enrollments
      .filter((item) => session && item.classId === session.classId)
      .map((item) => ({ userId: item.userId, userName: item.userName }));
    return ringkasPresensi(attendanceRecords, peserta);
  }, [attendanceRecords, enrollments, session]);
  const dendaPerId = useMemo(() => new Map(fines.map((item) => [item.id, item])), [fines]);

  const jalankan = useCallback(async () => {
    setMemproses(true);
    const hasil = konfirmasi === 'open' ? await openSession() : await closeSession();
    setPesan(hasil.message);
    setKonfirmasi(null);
    setMemproses(false);
  }, [konfirmasi, openSession, closeSession]);

  const header = (
    <View style={styles.header}>
      <Pressable accessibilityRole="button" accessibilityLabel="Kembali" onPress={onBack}
        style={({ pressed }) => [styles.back, pressed && styles.pressed]}>
        <ScheduleIcon name="backPrimary" size={20} tintColor={theme.colors.onHero} />
      </Pressable>
      <AssistantText style={styles.headerTitle} accessibilityRole="header">Detail Sesi</AssistantText>
      <View style={styles.headerSpacer} />
    </View>
  );

  if (loading) {
    return <AssistantScreen>{header}<ActivityIndicator style={styles.loading} accessibilityLabel="Memuat sesi" /></AssistantScreen>;
  }
  if (!session) {
    return <ErrorState title="Sesi tidak ditemukan" message="Sesi mungkin sudah dihapus." onRetry={onBack} retryLabel="Kembali" />;
  }
  const pemanggil = profile ? { uid: profile.id, role: profile.role, isAdmin: profile.isAdmin } : undefined;
  if (!bolehKelolaSesi(session, pemanggil)) {
    return (
      <ErrorState
        title="Bukan sesi kamu"
        message="Sesi ini bukan tanggung jawab kamu. Buka dari daftar Sesi Saya."
        onRetry={onBack}
        retryLabel="Kembali"
      />
    );
  }

  const status = session.status;
  const ditutup = status === 'closed';
  const tanggal = tanggalSesi(session.date);
  const batasIso = toIsoString(session.lateAfter);
  const statistik = [
    { kunci: 'present_on_time', nilai: ringkasan.tepatWaktu },
    { kunci: 'present_late', nilai: ringkasan.terlambat },
    { kunci: 'excused', nilai: ringkasan.izin },
    { kunci: 'belum', nilai: ringkasan.belumHadir },
  ] as const;

  const sesiKonfirmasi = {
    id: session.id,
    code: '',
    course: session.title,
    topic: session.title,
    className: '',
    date: tanggal,
    startTime: session.startTime,
    endTime: session.endTime,
    room: session.room,
    status: (status === 'scheduled' ? 'pending' : status) as 'pending' | 'open' | 'closed',
    participantIds: [] as readonly string[],
  };

  const tombol =
    status === 'closed' ? null : (
      <View style={styles.footer}>
        <Pressable
          testID={status === 'scheduled' ? 'asprak-buka-sesi' : 'asprak-tutup-sesi'}
          accessibilityRole="button"
          disabled={memproses}
          accessibilityState={{ disabled: memproses }}
          onPress={() => setKonfirmasi(status === 'scheduled' ? 'open' : 'close')}
          style={({ pressed }) => [
            styles.button,
            status === 'open' ? styles.secondary : styles.primary,
            memproses && styles.disabled,
            pressed && styles.pressed,
          ]}
        >
          <ScheduleIcon name={status === 'scheduled' ? 'doorOpenWhite' : 'lock'} size={18}
            tintColor={status === 'open' ? theme.colors.primary : undefined} />
          <AssistantText variant="label" style={status === 'open' ? styles.secondaryText : styles.primaryText}>
            {status === 'scheduled' ? 'Buka Sesi' : 'Tutup Sesi'}
          </AssistantText>
        </Pressable>
      </View>
    );

  return (
    <>
      <View style={styles.screen} importantForAccessibility={konfirmasi ? 'no-hide-descendants' : 'auto'}>
        <AssistantScreen footer={tombol}>
          {header}
          <View style={styles.card}>
            <View style={[styles.sessionBadge, status === 'open' && styles.sessionBadgeOpen]}>
              <AssistantText style={[styles.sessionBadgeText, status === 'open' && styles.sessionBadgeOpenText]}>
                {LABEL_SESI[status]}
              </AssistantText>
            </View>
            <AssistantText variant="cardTitle" accessibilityRole="header">{session.title}</AssistantText>
            <AssistantText variant="caption" tone="secondary">
              {formatSessionDate(tanggal)} · {session.startTime.replace(':', '.')}–{session.endTime.replace(':', '.')} WIB · {session.room}
            </AssistantText>
            {batasIso ? (
              <AssistantText variant="caption" tone="secondary" testID="asprak-batas-tepat-waktu">
                Batas tepat waktu {formatJamWIB(batasIso)} WIB
                {typeof session.lateFineAmount === 'number' ? ` · Denda terlambat ${formatRupiah(session.lateFineAmount)}` : ''}
              </AssistantText>
            ) : null}
          </View>

          <View style={styles.stats} accessibilityLiveRegion="polite">
            {statistik.map((item) => (
              <View key={item.kunci} style={styles.stat} accessible accessibilityLabel={`${labelStatus(item.kunci, ditutup)}: ${item.nilai}`}>
                <AssistantText variant="numeric">{item.nilai}</AssistantText>
                <AssistantText variant="caption" tone="secondary">{labelStatus(item.kunci, ditutup)}</AssistantText>
              </View>
            ))}
          </View>

          {pesan !== '' && (
            <AssistantText variant="caption" tone="accent" accessibilityLiveRegion="polite">{pesan}</AssistantText>
          )}

          <View style={styles.list}>
            <AssistantText variant="sectionTitle" accessibilityRole="header">
              Presensi praktikan ({ringkasan.hadir} hadir dari {ringkasan.total})
            </AssistantText>
            {ringkasan.baris.length === 0 ? (
              <AssistantText variant="caption" tone="secondary">Belum ada peserta di kelas sesi ini.</AssistantText>
            ) : (
              <View style={styles.roster}>
                {ringkasan.baris.map((baris, index) => (
                  <View key={baris.userId} style={[styles.person, index > 0 && styles.personBorder]}>
                    <View style={styles.personIdentity}>
                      <AssistantText style={styles.personName}>{baris.userName || 'Praktikan'}</AssistantText>
                      <AssistantText variant="caption" tone="secondary">
                        {keterangan(baris, dendaPerId, session.lateFineAmount, ditutup)}
                      </AssistantText>
                    </View>
                    <StatusPresensiBadge status={baris.status} sesiDitutup={ditutup} />
                  </View>
                ))}
              </View>
            )}
          </View>
        </AssistantScreen>
      </View>
      {konfirmasi && (
        <SessionConfirmation
          session={sesiKonfirmasi}
          mode={konfirmasi}
          present={ringkasan.hadir}
          total={ringkasan.total}
          onCancel={() => setKonfirmasi(null)}
          onConfirm={jalankan}
        />
      )}
    </>
  );
}

const gaya = (theme: Theme) => StyleSheet.create({
  screen: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44 },
  back: { minWidth: 44, minHeight: 44, justifyContent: 'center', alignItems: 'center' },
  headerTitle: { flex: 1, textAlign: 'center', fontSize: 18, lineHeight: 24, fontFamily: tokens.fonts.bold, color: theme.colors.onHero },
  headerSpacer: { width: 44 },
  loading: { marginTop: 32 },
  card: {
    gap: 8,
    padding: 18,
    backgroundColor: theme.colors.glassSurface,
    borderWidth: 1,
    borderColor: theme.colors.glassBorder,
    borderRadius: tokens.radius.card,
  },
  sessionBadge: { alignSelf: 'flex-start', paddingHorizontal: 9, paddingVertical: 4, borderRadius: tokens.radius.pill, backgroundColor: theme.colors.neutralSoft },
  sessionBadgeOpen: { backgroundColor: theme.colors.lime },
  sessionBadgeText: { fontSize: 11, lineHeight: 15, fontFamily: tokens.fonts.semibold, color: theme.colors.textSecondary },
  sessionBadgeOpenText: { color: theme.colors.onLime },
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  stat: {
    flexGrow: 1,
    flexBasis: '45%',
    gap: 2,
    padding: 14,
    backgroundColor: theme.colors.glassSurface,
    borderWidth: 1,
    borderColor: theme.colors.glassBorder,
    borderRadius: tokens.radius.card,
  },
  list: { gap: 12 },
  roster: { backgroundColor: theme.colors.glassSurface, borderWidth: 1, borderColor: theme.colors.glassBorder, borderRadius: tokens.radius.card, overflow: 'hidden' },
  person: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 13, paddingVertical: 12, gap: 10, minHeight: 60 },
  personBorder: { borderTopWidth: 1, borderTopColor: theme.colors.border },
  personIdentity: { flex: 1, gap: 3 },
  personName: { fontSize: 13, lineHeight: 18, fontFamily: tokens.fonts.semibold },
  footer: { paddingHorizontal: 24, paddingVertical: 16, backgroundColor: theme.colors.background, width: '100%', maxWidth: tokens.contentWidth, alignSelf: 'center' },
  button: { minHeight: 50, borderWidth: 1, borderRadius: tokens.radius.control, paddingHorizontal: 18, paddingVertical: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  primary: { backgroundColor: theme.colors.primaryFill, borderColor: theme.colors.primaryFill },
  secondary: { backgroundColor: theme.colors.glassSurface, borderColor: theme.colors.glassBorder },
  primaryText: { color: theme.colors.onPrimary },
  secondaryText: { color: theme.colors.primary },
  pressed: { opacity: 0.7 },
  disabled: { opacity: 0.5 },
});
