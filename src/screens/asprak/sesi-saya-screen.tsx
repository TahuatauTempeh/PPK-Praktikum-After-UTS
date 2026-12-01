import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { ErrorState } from '@/components/ErrorState';
import { useAuth } from '@/context/auth-context';
import { tanggalSesi } from '@/lib/lateness';
import { listenSessionsByAsprak, type FirestoreSession } from '@/lib/session-actions';
import { AssistantScreen } from '@/screens/asisten/components/assistant-screen';
import { AssistantText } from '@/screens/asisten/components/assistant-text';
import { ScheduleIcon } from '@/screens/asisten/components/schedule-icon';
import { formatSessionDate } from '@/screens/asisten/session-format';
import { tokens, useTheme, useThemedStyles, type Theme } from '@/theme';

type Props = {
  onOpen: (sessionId: string) => void;
  onBack: () => void;
};

const KELOMPOK = [
  { status: 'open', judul: 'Sedang Berlangsung', kosong: 'Tidak ada sesi yang sedang dibuka.' },
  { status: 'scheduled', judul: 'Akan Datang', kosong: 'Belum ada sesi terjadwal.' },
  { status: 'closed', judul: 'Selesai', kosong: 'Belum ada sesi yang selesai.' },
] as const;

const LABEL_SESI: Record<FirestoreSession['status'], string> = {
  scheduled: 'Belum dibuka',
  open: 'Dibuka',
  closed: 'Ditutup',
};

/** Sesi Saya: hanya sesi yang menjadi tanggung jawab Asprak ini (PRD S4 7.3, BR-06). */
export default function SesiSayaScreen({ onOpen, onBack }: Props) {
  const theme = useTheme();
  const styles = useThemedStyles(gaya);
  const { profile } = useAuth();
  const uid = profile?.id ?? '';
  const [sesi, setSesi] = useState<FirestoreSession[] | null>(null);
  const [galat, setGalat] = useState<string | null>(null);
  const [coba, setCoba] = useState(0);

  useEffect(() => {
    if (!uid) return undefined;
    return listenSessionsByAsprak(uid, setSesi, setGalat);
  }, [uid, coba]);

  const header = (
    <View style={styles.header}>
      <Pressable accessibilityRole="button" accessibilityLabel="Kembali" onPress={onBack}
        style={({ pressed }) => [styles.back, pressed && styles.pressed]}>
        <ScheduleIcon name="backPrimary" size={20} tintColor={theme.colors.onHero} />
      </Pressable>
      <AssistantText style={styles.headerTitle} accessibilityRole="header">Sesi Saya</AssistantText>
      <View style={styles.headerSpacer} />
    </View>
  );

  if (galat && sesi === null) {
    return (
      <ErrorState
        title="Sesi gagal dimuat"
        message={galat}
        retryLabel="Coba lagi"
        onRetry={() => {
          setGalat(null);
          setCoba((n) => n + 1);
        }}
      />
    );
  }

  return (
    <AssistantScreen>
      {header}
      {sesi === null ? (
        <ActivityIndicator style={styles.loading} accessibilityLabel="Memuat sesi" />
      ) : (
        KELOMPOK.map((kelompok) => {
          const daftar = sesi.filter((item) => item.status === kelompok.status);
          // Sesi selesai: terbaru dulu. Lainnya: terdekat dulu.
          if (kelompok.status === 'closed') daftar.reverse();
          return (
            <View key={kelompok.status} style={styles.section}>
              <AssistantText variant="sectionTitle" accessibilityRole="header">
                {kelompok.judul} ({daftar.length})
              </AssistantText>
              {daftar.length === 0 ? (
                <AssistantText variant="caption" tone="secondary">{kelompok.kosong}</AssistantText>
              ) : (
                daftar.map((item) => (
                  <Pressable
                    key={item.id}
                    testID={`sesi-saya-${item.id}`}
                    accessibilityRole="button"
                    accessibilityLabel={`${item.title}, ${LABEL_SESI[item.status]}`}
                    onPress={() => onOpen(item.id)}
                    style={({ pressed }) => [styles.card, item.status === 'open' && styles.cardOpen, pressed && styles.pressed]}
                  >
                    <View style={styles.cardTop}>
                      <AssistantText style={styles.cardTitle} numberOfLines={2}>{item.title}</AssistantText>
                      <View style={[styles.badge, item.status === 'open' && styles.badgeOpen]}>
                        <AssistantText style={[styles.badgeText, item.status === 'open' && styles.badgeOpenText]}>
                          {LABEL_SESI[item.status]}
                        </AssistantText>
                      </View>
                    </View>
                    <AssistantText variant="caption" tone="secondary">
                      {formatSessionDate(tanggalSesi(item.date))} · {item.startTime.replace(':', '.')}–
                      {item.endTime.replace(':', '.')} WIB · {item.room}
                    </AssistantText>
                  </Pressable>
                ))
              )}
            </View>
          );
        })
      )}
    </AssistantScreen>
  );
}

const gaya = (theme: Theme) => StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44 },
  back: { minWidth: 44, minHeight: 44, justifyContent: 'center', alignItems: 'center' },
  headerTitle: { flex: 1, textAlign: 'center', fontSize: 18, lineHeight: 24, fontFamily: tokens.fonts.bold, color: theme.colors.onHero },
  headerSpacer: { width: 44 },
  loading: { marginTop: 32 },
  section: { gap: 10 },
  card: {
    gap: 8,
    padding: 16,
    minHeight: 44,
    backgroundColor: theme.colors.glassSurface,
    borderWidth: 1,
    borderColor: theme.colors.glassBorder,
    borderRadius: tokens.radius.card,
  },
  cardOpen: { borderColor: theme.colors.primary },
  cardTop: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 },
  cardTitle: { flex: 1, fontSize: 15, lineHeight: 21, fontFamily: tokens.fonts.semibold },
  badge: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: tokens.radius.pill, backgroundColor: theme.colors.neutralSoft },
  badgeOpen: { backgroundColor: theme.colors.lime },
  badgeText: { fontSize: 11, lineHeight: 15, fontFamily: tokens.fonts.semibold, color: theme.colors.textSecondary },
  badgeOpenText: { color: theme.colors.onLime },
  pressed: { opacity: 0.7 },
});
