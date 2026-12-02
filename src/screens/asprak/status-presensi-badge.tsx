import { StyleSheet, View } from 'react-native';

import { AssistantText } from '@/screens/asisten/components/assistant-text';
import { tokens, useThemedStyles, type Theme } from '@/theme';

import { labelStatus, type StatusBaris } from './ringkasan-presensi';

/** Badge status presensi. Selalu berupa teks; warna hanya penguat (NFR-A11Y-01). */
export function StatusPresensiBadge({ status, sesiDitutup = false }: { status: StatusBaris; sesiDitutup?: boolean }) {
  const styles = useThemedStyles(gaya);
  return (
    <View style={[styles.badge, styles[status]]}>
      <AssistantText style={[styles.text, styles[`${status}Text`]]}>{labelStatus(status, sesiDitutup)}</AssistantText>
    </View>
  );
}

const gaya = (theme: Theme) =>
  StyleSheet.create({
    badge: {
      alignSelf: 'flex-end',
      paddingHorizontal: 9,
      paddingVertical: 4,
      borderRadius: tokens.radius.pill,
    },
    text: { fontSize: 11, lineHeight: 15, fontFamily: tokens.fonts.semibold },
    present_on_time: { backgroundColor: theme.colors.successSoft },
    present_on_timeText: { color: theme.colors.success },
    present_late: { backgroundColor: theme.colors.errorSoft },
    present_lateText: { color: theme.colors.error },
    excused: { backgroundColor: theme.colors.primarySoft },
    excusedText: { color: theme.colors.primary },
    belum: { backgroundColor: theme.colors.neutralSoft },
    belumText: { color: theme.colors.textSecondary },
  });
