import { StyleSheet, Text, View } from 'react-native';

import { radius, spacing, typography, useTheme, type ThemeColors } from '@/theme';

export type StatusTone = 'success' | 'primary' | 'neutral' | 'error';

// Pemetaan tiap tone status ke token warna latar, teks, dan titik indikator tema
const TONES: Record<StatusTone, { bg: keyof ThemeColors; fg: keyof ThemeColors; dot: keyof ThemeColors }> = {
  success: { bg: 'successSoft', fg: 'success', dot: 'success' },
  primary: { bg: 'primarySoft', fg: 'primary', dot: 'primary' },
  neutral: { bg: 'neutralSoft', fg: 'textSecondary', dot: 'iconMuted' },
  error: { bg: 'errorSoft', fg: 'error', dot: 'error' },
};

/** Badge status bersama: titik warna + label teks (DESIGN.md 8.7). */
export function StatusBadge({ label, tone }: { label: string; tone: StatusTone }) {
  const { colors } = useTheme();
  const t = TONES[tone];
  return (
    <View style={[styles.badge, { backgroundColor: colors[t.bg] }]}>
      <View style={[styles.dot, { backgroundColor: colors[t.dot] }]} />
      <Text style={[styles.text, { color: colors[t.fg] }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: spacing.xs + spacing.xxs,
    paddingHorizontal: spacing.sm + spacing.xxs,
    paddingVertical: spacing.xs,
    borderRadius: radius.pill,
  },
  dot: { width: 6, height: 6, borderRadius: radius.pill },
  text: { ...typography.caption, fontFamily: typography.label.fontFamily },
});
