import { router, type Href } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ErrorState } from '@/components/ErrorState';
import { LoadingState } from '@/components/LoadingState';
import { StatusBadge, type StatusTone } from '@/components/StatusBadge';
import { useAuth } from '@/context/auth-context';
import type { FirestoreSession } from '@/lib/session-actions';
import { AssistantScreen } from '@/screens/asisten/components/assistant-screen';
import { AssistantText } from '@/screens/asisten/components/assistant-text';
import { formatSessionDate } from '@/screens/asisten/session-format';
import { BarAtas } from '@/screens/shared/components/bar-atas';
import { tokens, useThemedStyles, type Theme } from '@/theme';
import type { DashboardPeriodFilter } from '@/types';

import {
  FINE_STATUS_LABEL,
  LAB_STATUS_LABEL,
  PERIOD_LABEL,
  formatPaidAt,
  formatPeriodRange,
  formatRupiah,
} from './format';
import { useAslabDashboard } from './use-aslab-dashboard';

const FILTERS: DashboardPeriodFilter[] = ['day', 'week', 'month'];

function sessionWhen(session: FirestoreSession) {
  return `${formatSessionDate(session.date)}, ${session.startTime}–${session.endTime} WIB`;
}

/** Dashboard keberlangsungan lab & keuangan denda untuk Aslab (PRD S4 7.2, 8.3). */
export default function AslabDashboardScreen() {
  // Ganti key memasang ulang semua listener Firestore saat pengguna menekan "Coba lagi".
  const [attempt, setAttempt] = useState(0);
  return <DashboardContent key={attempt} onRetry={() => setAttempt((n) => n + 1)} />;
}

function DashboardContent({ onRetry }: { onRetry: () => void }) {
  const styles = useThemedStyles(gaya);
  const { profile } = useAuth();
  const [filter, setFilter] = useState<DashboardPeriodFilter>('day');
  const [offset, setOffset] = useState(0);
  const { summary, labNames, loading, error, finesError, stale } = useAslabDashboard(filter, offset);

  if (loading) return <LoadingState message="Memuat dashboard..." />;
  if (error) return <ErrorState title="Dashboard tidak dapat dimuat" message={error} onRetry={onRetry} />;

  const { kpi, labStatuses, schedule, activityHistory, finance, range } = summary;
  const sessionTotal = kpi.sessions.ongoing + kpi.sessions.scheduled + kpi.sessions.closed;
  const labName = (id?: string) => (id && labNames.get(id)) || 'Lab tidak diketahui';

  return (
    <AssistantScreen edges={['top', 'left', 'right']}>
      {/* Bar atas bersama: logo Chrona, chip peran, avatar ke tab Akun (Profil) Aslab. */}
      <BarAtas profilHref="/(aslab)/akun" />
      <AssistantText variant="greeting" style={styles.onHero}>
        Halo, {profile?.name ?? 'Aslab'}
      </AssistantText>
      <AssistantText variant="pageTitle" accessibilityRole="header" style={styles.onHero}>
        Dashboard Lab
      </AssistantText>

      <View style={styles.segment} accessibilityRole="tablist">
        {FILTERS.map((item) => {
          const selected = item === filter;
          return (
            <Pressable
              key={item}
              accessibilityRole="tab"
              aria-selected={selected}
              onPress={() => {
                setFilter(item);
                setOffset(0);
              }}
              style={[styles.segmentItem, selected && styles.segmentItemActive]}>
              <AssistantText variant="label" style={selected ? styles.segmentTextActive : styles.segmentText}>
                {PERIOD_LABEL[item]}
              </AssistantText>
            </Pressable>
          );
        })}
      </View>

      <View style={styles.rangeRow}>
        <RangeButton label="‹" hint="Periode sebelumnya" onPress={() => setOffset((v) => v - 1)} />
        <Pressable
          accessibilityRole="button"
          accessibilityHint="Kembali ke periode saat ini"
          disabled={offset === 0}
          onPress={() => setOffset(0)}
          style={styles.rangeLabel}>
          <AssistantText variant="label" accessibilityLiveRegion="polite">
            {formatPeriodRange(range, filter)}
          </AssistantText>
        </Pressable>
        <RangeButton label="›" hint="Periode berikutnya" onPress={() => setOffset((v) => v + 1)} />
      </View>

      {stale ? (
        <View style={styles.offlineNotice} accessibilityLiveRegion="polite">
          <StatusBadge label="Offline" tone="error" />
          <AssistantText variant="caption" tone="secondary" style={styles.rowTitle}>
            Data mungkin belum terbaru.
          </AssistantText>
        </View>
      ) : null}

      <View style={styles.kpiGrid}>
        <Kpi label="Jumlah Lab" value={String(kpi.labCount)} />
        <Kpi label="Jumlah Praktikan" value={String(kpi.praktikanCount)} />
        <Kpi
          label="Sesi Periode Ini"
          value={String(sessionTotal)}
          caption={`${kpi.sessions.ongoing} berlangsung · ${kpi.sessions.scheduled} terjadwal · ${kpi.sessions.closed} selesai`}
        />
        <Kpi
          label="Denda Terverifikasi"
          value={finesError ? '–' : formatRupiah(kpi.fines.paidAmount)}
          caption={finesError ? 'Data denda tidak tersedia' : `Belum lunas ${formatRupiah(kpi.fines.unpaidAmount)}`}
        />
      </View>

      <Pressable
        accessibilityRole="button"
        onPress={() => router.push('/(aslab)/lab' as Href)}
        style={styles.manageButton}>
        <AssistantText variant="label" style={styles.manageText}>
          Kelola Laboratorium
        </AssistantText>
      </Pressable>

      <Section title="Status Laboratorium" empty={labStatuses.length === 0 ? 'Belum ada lab aktif yang Anda kelola.' : null}>
        {labStatuses.map(({ lab, status, session }) => (
          <Row
            key={lab.id}
            title={lab.name}
            tone={status === 'ongoing' ? 'success' : status === 'upcoming' ? 'primary' : 'neutral'}
            badge={LAB_STATUS_LABEL[status]}
            lines={[
              [lab.building, lab.floor && `Lantai ${lab.floor}`, lab.room].filter(Boolean).join(' · '),
              session ? `${session.title} · ${sessionWhen(session)}` : 'Belum ada jadwal',
            ]}
          />
        ))}
      </Section>

      <Section title="Sedang Berlangsung" empty={schedule.ongoing.length === 0 ? 'Tidak ada sesi berlangsung pada periode ini.' : null}>
        {schedule.ongoing.map((session) => (
          <Row
            key={session.id}
            title={session.title}
            tone="success"
            badge="Berlangsung"
            lines={[labName(session.laboratoryId), sessionWhen(session)]}
          />
        ))}
      </Section>

      <Section title="Akan Datang" empty={schedule.upcoming.length === 0 ? 'Tidak ada jadwal mendatang pada periode ini.' : null}>
        {schedule.upcoming.map((session) => (
          <Row
            key={session.id}
            title={session.title}
            tone="primary"
            badge="Terjadwal"
            lines={[labName(session.laboratoryId), sessionWhen(session)]}
          />
        ))}
      </Section>

      <Section title="Riwayat Kegiatan Laboratorium" empty={activityHistory.length === 0 ? 'Belum ada sesi selesai pada periode ini.' : null}>
        {activityHistory.map(({ session, attendance }) => (
          <Row
            key={session.id}
            title={session.title}
            tone="neutral"
            badge="Selesai"
            lines={[
              `${labName(session.laboratoryId)} · ${sessionWhen(session)}`,
              `Tepat waktu ${attendance.onTime} · Terlambat ${attendance.late} · Izin ${attendance.excused}`,
            ]}
          />
        ))}
      </Section>

      <Section
        title="Riwayat Keuangan Denda"
        subtitle={finesError ? undefined : `Pemasukan terverifikasi ${formatRupiah(kpi.fines.paidAmount)}`}
        empty={
          finesError
            ? `Data denda tidak dapat dimuat. ${finesError}`
            : finance.items.length === 0
              ? 'Belum ada tagihan denda pada periode ini.'
              : null
        }>
        {finance.items.map((fine) => (
          <Row
            key={fine.id}
            title={`${fine.userName || 'Tanpa nama'} · ${fine.userNim || '–'}`}
            tone={fine.status === 'success' ? 'success' : fine.status === 'failed' ? 'error' : 'neutral'}
            badge={FINE_STATUS_LABEL[fine.status]}
            lines={[
              `${fine.sessionTitle} · tagihan ${fine.sessionDate ? formatSessionDate(fine.sessionDate) : '–'}`,
              `${formatRupiah(fine.amount)} · dibayar ${formatPaidAt(fine.paidAt)}`,
            ]}
          />
        ))}
      </Section>
    </AssistantScreen>
  );
}

function RangeButton({ label, hint, onPress }: { label: string; hint: string; onPress: () => void }) {
  const styles = useThemedStyles(gaya);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={hint} onPress={onPress} style={styles.rangeButton}>
      <AssistantText variant="sectionHeading">
        {label}
      </AssistantText>
    </Pressable>
  );
}

function Kpi({ label, value, caption }: { label: string; value: string; caption?: string }) {
  const styles = useThemedStyles(gaya);
  return (
    <View style={styles.kpi} accessible accessibilityLabel={`${label}: ${value}${caption ? `. ${caption}` : ''}`}>
      <AssistantText variant="caption" tone="secondary">
        {label}
      </AssistantText>
      <AssistantText variant="numeric" numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </AssistantText>
      {caption ? (
        <AssistantText variant="tiny" tone="secondary">
          {caption}
        </AssistantText>
      ) : null}
    </View>
  );
}

function Section({
  title,
  subtitle,
  empty,
  children,
}: {
  title: string;
  subtitle?: string;
  empty: string | null;
  children: ReactNode;
}) {
  const styles = useThemedStyles(gaya);
  return (
    <View style={styles.section}>
      {/* Bagian ini berada di bawah gradien hero, jadi memakai warna teks biasa. */}
      <AssistantText variant="sectionTitle" accessibilityRole="header">
        {title}
      </AssistantText>
      {subtitle ? (
        <AssistantText variant="caption" tone="secondary">
          {subtitle}
        </AssistantText>
      ) : null}
      {empty ? (
        <View style={styles.card}>
          <AssistantText tone="secondary">{empty}</AssistantText>
        </View>
      ) : (
        children
      )}
    </View>
  );
}

function Row({ title, badge, tone, lines }: { title: string; badge: string; tone: StatusTone; lines: string[] }) {
  const styles = useThemedStyles(gaya);
  return (
    <View style={styles.card}>
      <View style={styles.rowHead}>
        <AssistantText variant="label" style={styles.rowTitle}>
          {title}
        </AssistantText>
        <StatusBadge label={badge} tone={tone} />
      </View>
      {lines.map((line, index) => (
        <AssistantText key={index} variant="caption" tone="secondary">
          {line}
        </AssistantText>
      ))}
    </View>
  );
}

const gaya = (theme: Theme) =>
  StyleSheet.create({
    onHero: { color: theme.colors.onHero },
    segment: {
      flexDirection: 'row',
      marginTop: tokens.spacing.base,
      padding: tokens.spacing.xs,
      borderRadius: tokens.radius.pill,
      backgroundColor: theme.colors.glassMuted,
    },
    segmentItem: {
      flex: 1,
      minHeight: 44,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: tokens.radius.pill,
    },
    segmentItemActive: { backgroundColor: theme.colors.surface },
    // Segmen dan rentang periode sudah di bawah bagian gelap gradien, jadi memakai warna teks biasa.
    segmentText: { color: theme.colors.textSecondary },
    segmentTextActive: { color: theme.colors.primary },
    rangeRow: {
      flexDirection: 'row',
      alignItems: 'center',
      marginTop: tokens.spacing.sm,
    },
    rangeButton: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
    rangeLabel: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
    kpiGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: tokens.spacing.md,
      marginTop: tokens.spacing.sm,
    },
    kpi: {
      flexBasis: '45%',
      flexGrow: 1,
      gap: tokens.spacing.xxs,
      padding: tokens.spacing.base,
      borderRadius: tokens.radius.block,
      backgroundColor: theme.colors.surface,
    },
    manageButton: {
      marginTop: tokens.spacing.base,
      minHeight: 48,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: tokens.radius.button,
      backgroundColor: theme.colors.primaryFill,
    },
    manageText: { color: theme.colors.onPrimary },
    section: { gap: tokens.spacing.sm, marginTop: tokens.spacing.page },
    card: {
      gap: tokens.spacing.xs,
      padding: tokens.spacing.base,
      borderRadius: tokens.radius.block,
      backgroundColor: theme.colors.surface,
    },
    rowHead: { flexDirection: 'row', alignItems: 'flex-start', gap: tokens.spacing.sm },
    rowTitle: { flex: 1 },
    offlineNotice: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: tokens.spacing.sm,
      marginTop: tokens.spacing.sm,
      padding: tokens.spacing.base,
      borderRadius: tokens.radius.block,
      backgroundColor: theme.colors.surface,
    },
  });
