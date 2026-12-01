/**
 * TagihanScreen: daftar tagihan denda keterlambatan praktikan + akses ke Riwayat Pembayaran
 * (Sprint 4 - Dev 4, FR-PAY-01, UAT-PAY-01).
 */

import { router, type Href } from 'expo-router';
import React, { useMemo } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { useMyFines } from '@/hooks/use-payments';
import { formatRupiah } from '@/lib/payment-format';
import { Hero } from '@/screens/praktikan/components/hero';
import { Kosong } from '@/screens/praktikan/components/kosong';
import { KilauKaca } from '@/screens/praktikan/components/latar';
import { Layar } from '@/screens/praktikan/components/layar';
import { Tombol } from '@/screens/praktikan/components/tombol';
import { formatTanggalPendek } from '@/screens/praktikan/format';
import { useUserPraktikan } from '@/screens/praktikan/guard';
import { useTheme, useThemedStyles, type Theme } from '@/theme';

import { PaymentBadge } from './payment-badge';

export default function TagihanScreen() {
  const theme = useTheme();
  const styles = useThemedStyles(createStyles);
  const currentUser = useUserPraktikan();
  const { fines, loading, error, refresh } = useMyFines(currentUser?.id ?? '');

  const summary = useMemo(() => {
    let unpaidCount = 0;
    let pendingCount = 0;
    let paidCount = 0;

    for (const fine of fines) {
      if (fine.status === 'success') paidCount += 1;
      else if (fine.status === 'pending') pendingCount += 1;
      else unpaidCount += 1;
    }

    return { unpaidCount, pendingCount, paidCount };
  }, [fines]);

  if (!currentUser) return null;

  return (
    <Layar>
      <Hero
        judul="Tagihan denda"
        watermark="riwayat"
        statistik={[
          { nilai: String(summary.unpaidCount), label: 'Belum bayar' },
          { nilai: String(summary.pendingCount), label: 'Pending' },
          { nilai: String(summary.paidCount), label: 'Lunas' },
        ]}
      />

      <Tombol
        label="Lihat Riwayat Pembayaran"
        varian="lembut"
        panah
        onPress={() => router.push('/praktikan/riwayat-pembayaran' as Href)}
      />

      <View style={styles.list}>
        {loading ? (
          <View style={styles.loadingWrap}>
            <ActivityIndicator size="large" color={theme.colors.primary} />
            <Text style={styles.loadingText}>Memuat tagihan denda...</Text>
          </View>
        ) : error ? (
          <Kosong
            ikon="riwayat"
            judul="Gagal memuat tagihan"
            keterangan={error}
            aksi={{ label: 'Coba lagi', onPress: refresh }}
          />
        ) : fines.length === 0 ? (
          <Kosong
            ikon="riwayat"
            judul="Tidak ada tagihan denda"
            keterangan="Kamu belum memiliki tagihan keterlambatan praktikum."
          />
        ) : (
          fines.map((fine) => (
            <Pressable
              key={fine.id}
              accessibilityRole="button"
              accessibilityLabel={`Tagihan ${fine.sessionTitle}, nominal ${formatRupiah(fine.amount)}, status ${fine.status}`}
              onPress={() =>
                router.push(`/praktikan/tagihan/${fine.id}` as Href)
              }
              style={({ pressed }) => [
                styles.card,
                pressed && styles.cardPressed,
              ]}
            >
              <KilauKaca />
              <View style={styles.cardHeader}>
                <Text style={styles.cardTitle} numberOfLines={2}>
                  {fine.sessionTitle}
                </Text>
                <PaymentBadge kind="fine" status={fine.status} />
              </View>

              <Text style={styles.metaText}>
                {fine.sessionDate ? formatTanggalPendek(fine.sessionDate) : 'Tanggal sesi'}
                {fine.lateMinutes > 0
                  ? ` · Terlambat ${Math.round(fine.lateMinutes)} menit`
                  : ''}
              </Text>

              <View style={styles.cardFooter}>
                <Text style={styles.amount}>{formatRupiah(fine.amount)}</Text>
                <Text style={styles.actionHint}>Lihat rincian →</Text>
              </View>
            </Pressable>
          ))
        )}
      </View>
    </Layar>
  );
}

const createStyles = (theme: Theme) =>
  StyleSheet.create({
    list: {
      gap: theme.spacing.md,
    },
    loadingWrap: {
      paddingVertical: theme.spacing.lg,
      alignItems: 'center',
      gap: theme.spacing.md,
    },
    loadingText: {
      ...theme.typography.caption,
      color: theme.colors.textSecondary,
    },
    card: {
      minHeight: 44,
      borderRadius: theme.radius.card,
      borderWidth: 1,
      borderColor: theme.colors.glassBorder,
      backgroundColor: theme.colors.glassCard,
      padding: theme.spacing.base,
      gap: theme.spacing.sm,
      overflow: 'hidden',
      boxShadow: theme.colors.shadow,
    },
    cardPressed: {
      opacity: 0.85,
    },
    cardHeader: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      justifyContent: 'space-between',
      gap: theme.spacing.sm,
    },
    cardTitle: {
      ...theme.typography.sectionTitle,
      color: theme.colors.textPrimary,
      flex: 1,
    },
    metaText: {
      ...theme.typography.caption,
      color: theme.colors.textSecondary,
    },
    cardFooter: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingTop: theme.spacing.xs,
    },
    amount: {
      ...theme.typography.cardTitle,
      color: theme.colors.primary,
    },
    actionHint: {
      ...theme.typography.caption,
      fontFamily: theme.fonts.semibold,
      color: theme.colors.primary,
    },
  });
