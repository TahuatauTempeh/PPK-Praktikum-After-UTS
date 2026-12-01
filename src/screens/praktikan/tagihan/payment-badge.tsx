/**
 * PaymentBadge: lencana status tagihan/pembayaran dengan simbol + teks (NFR-A11Y-01).
 */

import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import {
  getFineStatusMeta,
  getPaymentStatusMeta,
  type StatusMeta,
} from '@/lib/payment-format';
import { useTheme, useThemedStyles, type Theme } from '@/theme';
import type { FinePaymentStatus, PaymentStatus } from '@/types';

type PaymentBadgeProps =
  | { kind: 'fine'; status: FinePaymentStatus }
  | { kind: 'payment'; status: PaymentStatus };

export function PaymentBadge(props: PaymentBadgeProps) {
  const theme = useTheme();
  const styles = useThemedStyles(createStyles);

  const meta: StatusMeta =
    props.kind === 'fine'
      ? getFineStatusMeta(props.status)
      : getPaymentStatusMeta(props.status);

  const palette =
    meta.tone === 'success'
      ? { bg: theme.colors.successSoft, fg: theme.colors.success }
      : meta.tone === 'failed'
        ? { bg: theme.colors.errorSoft, fg: theme.colors.error }
        : meta.tone === 'pending'
          ? { bg: theme.colors.primarySoft, fg: theme.colors.primary }
          : { bg: theme.colors.neutralSoft, fg: theme.colors.textSecondary };

  return (
    <View
      accessibilityRole="text"
      accessibilityLabel={`Status ${meta.label}`}
      style={[styles.badge, { backgroundColor: palette.bg }]}
    >
      <Text style={[styles.symbol, { color: palette.fg }]} accessible={false}>
        {meta.symbol}
      </Text>
      <Text style={[styles.label, { color: palette.fg }]}>{meta.label}</Text>
    </View>
  );
}

const createStyles = (theme: Theme) =>
  StyleSheet.create({
    badge: {
      flexDirection: 'row',
      alignItems: 'center',
      alignSelf: 'flex-start',
      gap: theme.spacing.xs,
      paddingHorizontal: theme.spacing.sm,
      paddingVertical: theme.spacing.xs,
      borderRadius: theme.radius.pill,
    },
    symbol: {
      ...theme.typography.tiny,
      fontFamily: theme.fonts.bold,
    },
    label: {
      ...theme.typography.tiny,
      fontFamily: theme.fonts.semibold,
    },
  });
