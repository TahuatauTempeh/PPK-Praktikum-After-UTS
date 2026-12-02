/**
 * RiwayatPembayaranScreen: daftar riwayat transaksi pembayaran persisten dari Firestore
 * (Sprint 4 - Dev 4, FR-PNOT-04, FR-PNOT-05, UAT-PAY-09, UAT-PNOT-05).
 *
 * Setiap kartu menampilkan 5 informasi wajib:
 *  1. Informasi sesi
 *  2. Tanggal tagihan
 *  3. Nominal denda
 *  4. Waktu transaksi (WIB)
 *  5. Status pembayaran (Pending, Berhasil, Gagal)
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

import { useMyPaymentTransactions } from '@/hooks/use-payments';
import {
  formatPaymentMethod,
  formatRupiah,
  formatTimestampWIB,
} from '@/lib/payment-format';
import { Hero } from '@/screens/praktikan/components/hero';
import { Ikon } from '@/screens/praktikan/components/ikon';
import { Kosong } from '@/screens/praktikan/components/kosong';
import { KilauKaca } from '@/screens/praktikan/components/latar';
import { Layar } from '@/screens/praktikan/components/layar';
import { useUserPraktikan } from '@/screens/praktikan/guard';
import { PaymentBadge } from '@/screens/praktikan/tagihan/payment-badge';
import { useTheme, useThemedStyles, type Theme } from '@/theme';

const ALL_EDGES = ['top', 'left', 'right', 'bottom'] as const;

export default function RiwayatPembayaranScreen() {
  const theme = useTheme();
  const styles = useThemedStyles(createStyles);
  const currentUser = useUserPraktikan();
  const { transactions, loading, error, refresh } = useMyPaymentTransactions(
    currentUser?.id ?? ''
  );

  const stats = useMemo(() => {
    let successCount = 0;
    let pendingCount = 0;
    let failedCount = 0;
    for (const tx of transactions) {
      if (tx.status === 'success') successCount += 1;
      else if (tx.status === 'pending') pendingCount += 1;
      else failedCount += 1;
    }
    return { successCount, pendingCount, failedCount };
  }, [transactions]);

  if (!currentUser) return null;

  function handleBack() {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(praktikan)/tagihan' as Href);
    }
  }

  return (
    <Layar edges={ALL_EDGES}>
      <View style={styles.topBar}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Kembali"
          onPress={handleBack}
          style={({ pressed }) => [styles.backButton, pressed && styles.pressed]}
        >
          <Ikon nama="kembali" ukuran={20} warna={theme.colors.onHero} />
        </Pressable>
        <Text style={styles.topTitle}>Riwayat Pembayaran</Text>
      </View>

      <Hero
        judul="Riwayat pembayaran"
        watermark="riwayat"
        statistik={[
          { nilai: String(stats.successCount), label: 'Berhasil' },
          { nilai: String(stats.pendingCount), label: 'Pending' },
          { nilai: String(stats.failedCount), label: 'Gagal' },
        ]}
      />

      <View style={styles.list}>
        {loading ? (
          <View style={styles.loadingWrap}>
            <ActivityIndicator size="large" color={theme.colors.primary} />
            <Text style={styles.loadingText}>Memuat riwayat pembayaran...</Text>
          </View>
        ) : error ? (
          <Kosong
            ikon="riwayat"
            judul="Gagal memuat riwayat"
            keterangan={error}
            aksi={{ label: 'Coba lagi', onPress: refresh }}
          />
        ) : transactions.length === 0 ? (
          <Kosong
            ikon="riwayat"
            judul="Belum ada transaksi pembayaran"
            keterangan="Riwayat transaksi denda akan tersimpan otomatis di sini."
            aksi={{
              label: 'Lihat Tagihan',
              onPress: () => router.navigate('/(praktikan)/tagihan' as Href),
            }}
          />
        ) : (
          transactions.map((tx) => (
            <Pressable
              key={tx.orderId}
              accessibilityRole="button"
              accessibilityLabel={`Transaksi ${tx.sessionTitle}, nominal ${formatRupiah(tx.amount)}, status ${tx.status}`}
              onPress={() => {
                if (tx.fineId) {
                  router.push(`/praktikan/tagihan/${tx.fineId}` as Href);
                }
              }}
              style={({ pressed }) => [
                styles.card,
                pressed && styles.pressed,
              ]}
            >
              <KilauKaca />
              <View style={styles.cardHeader}>
                <Text style={styles.cardTitle} numberOfLines={2}>
                  {tx.sessionTitle}
                </Text>
                <PaymentBadge kind="payment" status={tx.status} />
              </View>

              <Text style={styles.amount}>{formatRupiah(tx.amount)}</Text>

              <View style={styles.divider} />

              <View style={styles.row}>
                <Text style={styles.label}>Tanggal tagihan</Text>
                <Text style={styles.value}>
                  {formatTimestampWIB(tx.fineCreatedAt)}
                </Text>
              </View>

              <View style={styles.row}>
                <Text style={styles.label}>Waktu transaksi</Text>
                <Text style={styles.value}>
                  {formatTimestampWIB(tx.transactionTime ?? tx.createdAt)}
                </Text>
              </View>

              <View style={styles.row}>
                <Text style={styles.label}>Metode</Text>
                <Text style={styles.value}>
                  {formatPaymentMethod(tx.paymentType)}
                </Text>
              </View>

              <View style={styles.row}>
                <Text style={styles.label}>ID Order</Text>
                <Text style={styles.orderId} numberOfLines={1}>
                  {tx.orderId}
                </Text>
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
    topBar: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.md,
    },
    backButton: {
      minWidth: 44,
      minHeight: 44,
      borderRadius: theme.radius.pill,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.colors.heroWash,
    },
    pressed: {
      opacity: 0.8,
    },
    topTitle: {
      ...theme.typography.sectionHeading,
      color: theme.colors.onHero,
      flex: 1,
    },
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
      gap: theme.spacing.xs,
      overflow: 'hidden',
      boxShadow: theme.colors.shadow,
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
    amount: {
      ...theme.typography.cardTitle,
      color: theme.colors.primary,
      paddingVertical: theme.spacing.xxs,
    },
    divider: {
      height: 1,
      backgroundColor: theme.colors.hairline,
      marginVertical: theme.spacing.xs,
    },
    row: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      gap: theme.spacing.md,
    },
    label: {
      ...theme.typography.caption,
      color: theme.colors.textSecondary,
    },
    value: {
      ...theme.typography.caption,
      fontFamily: theme.fonts.semibold,
      color: theme.colors.textPrimary,
      textAlign: 'right',
      flexShrink: 1,
    },
    orderId: {
      ...theme.typography.tiny,
      fontFamily: theme.fonts.mono,
      color: theme.colors.textSecondary,
      textAlign: 'right',
      flexShrink: 1,
    },
  });
