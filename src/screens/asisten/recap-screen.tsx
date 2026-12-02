import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { ErrorState } from '@/components/ErrorState';
import { LoadingState } from '@/components/LoadingState';
import { HeroCard } from '@/screens/shared/components/hero-card';

import { AssistantScreen } from './components/assistant-screen';
import { AssistantText } from './components/assistant-text';
import { AssistantTopBar } from './components/assistant-top-bar';
import { RecapCard } from './components/recap-card';
import { RecapFilterDialog } from './components/recap-filter-dialog';
import { ScheduleIcon } from './components/schedule-icon';
import { tanggalHariIniWIB } from './jadwal-aktif';
import { buildRecap, type DateRange } from './recap-data';
import { expandRangeForSession, initialRecapRange } from './recap-range';
import { formatSessionDate } from './session-format';
import { useAssistantRecapData } from './use-assistant-data';
import {
  tokens,
  useThemedStyles,
  useTheme,
  type Theme,
} from '@/theme';

type Props = { initialSessionId?: string; onSchedule: () => void; onDetail: (id: string) => void; onBack?: () => void };
export default function RecapScreen({ initialSessionId = '', onSchedule, onDetail, onBack }: Props) {
  const theme = useTheme();
  const styles = useThemedStyles(gaya);
  const { width } = useWindowDimensions();
  const { sessions, attendance, participants, loading, error } = useAssistantRecapData();
  const [range, setRange] = useState<DateRange | null>(() =>
    initialRecapRange(tanggalHariIniWIB()),
  );
  const seenSessionRef = useRef<string | undefined>(undefined);
  const [selectedId, setSelectedId] = useState(initialSessionId);
  const [expandedId, setExpandedId] = useState(initialSessionId);
  const [dialog, setDialog] = useState<'date' | 'session' | null>(null);

  useEffect(() => {
    const initial = sessions.find(session => session.id === initialSessionId);
    const next = expandRangeForSession(
      range,
      initial?.date,
      initialSessionId,
      seenSessionRef.current,
    );
    if (next.range !== range) setRange(next.range);
    seenSessionRef.current = next.seenSessionId;
  }, [sessions, initialSessionId, range]);

  if (loading) return <LoadingState message="Memuat rekap..." />;
  if (error) return <ErrorState message={error} />;

  const { rows, present, percent } = buildRecap(sessions, attendance, range, selectedId);
  const closedSessions = sessions.filter(session => session.status === 'closed')
    .sort((a, b) => `${b.date}T${b.startTime}`.localeCompare(`${a.date}T${a.startTime}`));
  const expanded = rows.find(row => row.session.id === expandedId)?.session.id ?? rows[0]?.session.id;
  const selected = sessions.find(session => session.id === selectedId);
  const dateLabel = range ? `${formatSessionDate(range.start)}–${formatSessionDate(range.end)}` : 'Semua tanggal';
  const sessionLabel = selected ? selected.topic : selectedId ? 'Sesi tidak tersedia' : 'Semua sesi';

  return (
    <>
      <View style={styles.screen} aria-hidden={dialog !== null} importantForAccessibility={dialog ? 'no-hide-descendants' : 'auto'}>
        <AssistantScreen
          header={onBack ? <AssistantTopBar onBack={onBack} title="Rekap" /> : undefined}
          edges={['top', 'left', 'right']}
        >
          <HeroCard
            backgroundColor={theme.colors.glassHero}
            watermark={<ScheduleIcon name="chartWhite" size={126} />}
            padding={20}
            gap={12}
          >
            <View style={styles.heroTop}>
              <AssistantText style={styles.eyebrow}>HASIL PRAKTIKUM</AssistantText>
            </View>
            <AssistantText variant="pageTitle" accessibilityRole="header" style={styles.title}>Rekap presensi</AssistantText>
            <View style={styles.metrics} accessibilityLiveRegion="polite">
              {[{ label: 'Sesi ditutup', value: rows.length }, { label: 'Total hadir', value: present },
                { label: 'Kehadiran', value: percent === null ? '—' : `${percent}%` }].map((metric, index) => (
                  <View style={[styles.metric, index < 2 && styles.metricDivider]} key={metric.label}>
                    <AssistantText tone="accent" style={[styles.metricNumber, width < 360 && styles.metricNumberCompact]} numberOfLines={1}>{metric.value}</AssistantText>
                    <AssistantText variant="caption" tone="secondary" style={styles.metricLabel}>{metric.label}</AssistantText>
                  </View>
                ))}
            </View>
          </HeroCard>
          <View style={styles.filters}>
            <Pressable accessibilityRole="button" accessibilityLabel={`Filter tanggal: ${dateLabel}`}
              accessibilityState={{ expanded: dialog === 'date' }} onPress={() => setDialog('date')}
              style={({ pressed }) => [styles.filter, styles.dateFilter, pressed && styles.pressed]}>
              <ScheduleIcon name="filterCalendar" size={16} tintColor={theme.colors.primary} />
              <AssistantText variant="caption" style={styles.filterText}>{range && range.start.slice(0, 7) === range.end.slice(0, 7)
                ? `${Number(range.start.slice(8))}–${formatSessionDate(range.end)}` : dateLabel}</AssistantText>
              <ScheduleIcon name="chevron" size={14} tintColor={theme.colors.iconMuted} />
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel={`Filter sesi: ${sessionLabel}`}
              accessibilityState={{ expanded: dialog === 'session' }} onPress={() => setDialog('session')}
              style={({ pressed }) => [styles.filter, pressed && styles.pressed]}>
              <AssistantText variant="caption" style={styles.filterText}>{sessionLabel}</AssistantText>
              <ScheduleIcon name="chevron" size={14} tintColor={theme.colors.iconMuted} />
            </Pressable>
          </View>
          {rows.length ? (
            <View style={styles.list}>
              <View style={styles.listHeading}>
                <AssistantText style={styles.sectionTitle} accessibilityRole="header">Hasil per sesi</AssistantText>
                <AssistantText variant="caption" tone="secondary" style={styles.small}>Terbaru lebih dulu</AssistantText>
              </View>
              {rows.map(row => <RecapCard key={row.session.id} row={row} attendance={attendance} participants={participants}
                expanded={row.session.id === expanded} onExpand={() => setExpandedId(row.session.id)} onDetail={() => onDetail(row.session.id)} />)}
            </View>
          ) : (
            <View style={styles.empty}>
              <View style={styles.emptyIcon}><ScheduleIcon name="chartEmpty" size={34} tintColor={theme.colors.primary} /></View>
              <AssistantText accessibilityRole="header" style={styles.emptyTitle}>{closedSessions.length ? 'Tidak ada rekap untuk filter ini' : 'Belum ada rekap'}</AssistantText>
              <AssistantText tone="secondary" style={styles.center}>{closedSessions.length
                ? 'Tidak ada sesi ditutup yang cocok dengan tanggal dan sesi pilihan. Ubah filter untuk melihat rekap lainnya.'
                : 'Rekap tersedia setelah sesi ditutup. Buka jadwal untuk mengelola sesi praktikum Anda.'}</AssistantText>
              {closedSessions.length > 0 && <Pressable accessibilityRole="button" onPress={() => { setRange(initialRecapRange(tanggalHariIniWIB())); setSelectedId(''); }} style={styles.reset}>
                <AssistantText variant="label" tone="accent">Reset filter</AssistantText>
              </Pressable>}
              <Pressable accessibilityRole="button" onPress={onSchedule} style={({ pressed }) => [styles.primary, pressed && styles.pressed]}>
                <ScheduleIcon name="calendarButton" size={18} />
                <AssistantText variant="label" style={styles.white}>Kembali ke jadwal</AssistantText>
              </Pressable>
            </View>
          )}
        </AssistantScreen>
      </View>
      {dialog && <RecapFilterDialog kind={dialog} range={range} selectedId={selectedId} sessions={closedSessions}
        onRange={next => { setRange(next); setDialog(null); }}
        onSelect={next => { setSelectedId(next); setExpandedId(next); setDialog(null); }} onCancel={() => setDialog(null)} />}
    </>
  );
}
const gaya = (theme: Theme) => StyleSheet.create({
  screen: { flex: 1 },
  heroTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
  eyebrow: { fontSize: 10, lineHeight: 16, letterSpacing: 1.6, fontFamily: tokens.fonts.semibold, color: theme.colors.heroSoft },
  title: { fontSize: 28, lineHeight: 35, letterSpacing: -0.8, color: theme.colors.onHero },
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  filter: { flexGrow: 1, flexBasis: 140, flexDirection: 'row', alignItems: 'center', gap: 7, minHeight: 44, paddingHorizontal: 11, paddingVertical: 10, borderWidth: 1, borderColor: theme.colors.glassBorder, borderRadius: tokens.radius.control, backgroundColor: theme.colors.glassSurface },
  dateFilter: { flexBasis: 185 },
  filterText: { flex: 1 },
  metrics: { marginTop: 4, paddingTop: 14, flexDirection: 'row', flexWrap: 'wrap', borderTopWidth: 1, borderTopColor: theme.colors.heroLine },
  metric: { flex: 1, minWidth: 60, gap: 5, paddingHorizontal: 8, paddingVertical: 4 },
  metricDivider: { marginRight: 8, borderRightWidth: 1, borderRightColor: theme.colors.heroLine },
  metricNumber: { fontSize: 20, lineHeight: 28, fontFamily: tokens.fonts.bold, color: theme.colors.onHero, letterSpacing: -0.7 },
  metricNumberCompact: { fontSize: 16, lineHeight: 22, letterSpacing: -0.4 },
  metricLabel: { fontSize: 10, lineHeight: 16, color: theme.colors.heroSoft },
  small: { fontSize: 11, lineHeight: 16 },
  sectionTitle: { fontSize: 20, lineHeight: 27, fontFamily: tokens.fonts.bold, letterSpacing: -0.4 },
  list: { gap: 13 },
  listHeading: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  empty: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', gap: 16, paddingVertical: 32 },
  emptyIcon: { width: 84, height: 84, borderRadius: tokens.radius.panel, backgroundColor: theme.colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  emptyTitle: { fontFamily: tokens.fonts.bold, fontSize: 20, lineHeight: 27, textAlign: 'center' },
  center: { textAlign: 'center', paddingHorizontal: 22 },
  reset: { alignItems: 'center', justifyContent: 'center', minHeight: 44, padding: 12 },
  primary: { alignSelf: 'stretch', flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', minHeight: 50, paddingHorizontal: 18, paddingVertical: 14, backgroundColor: theme.colors.primaryFill, borderRadius: tokens.radius.control },
  white: { color: theme.colors.onPrimary },
  pressed: { opacity: 0.7 },
});
