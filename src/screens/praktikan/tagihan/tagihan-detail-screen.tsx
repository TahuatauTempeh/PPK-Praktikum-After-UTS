/**
 * TagihanDetailScreen: rincian satu tagihan denda + tombol Bayar Sekarang lewat backend Midtrans
 * (Sprint 4 - Dev 4, FR-PAY-01..03, FR-FINE-05).
 */

import { router, useLocalSearchParams, type Href } from 'expo-router';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { useFineDetail } from '@/hooks/use-payments';
import { formatRupiah, formatTimestampWIB } from '@/lib/payment-format';
import { createFinePayment } from '@/lib/payment-service';
import { Ikon } from '@/screens/praktikan/components/ikon';
import { Kosong } from '@/screens/praktikan/components/kosong';
import { KilauKaca } from '@/screens/praktikan/components/latar';
import { Layar } from '@/screens/praktikan/components/layar';
import { Tombol } from '@/screens/praktikan/components/tombol';
import { formatTanggal } from '@/screens/praktikan/format';
import { useUserPraktikan } from '@/screens/praktikan/guard';
import { useTheme, useThemedStyles, type Theme } from '@/theme';

import { PaymentBadge } from './payment-badge';

const ALL_EDGES = ['top', 'left', 'right', 'bottom'] as const;

export default function TagihanDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const theme = useTheme();
  const styles = useThemedStyles(createStyles);
  const currentUser = useUserPraktikan();
  const { fine, loading, error, refresh } = useFineDetail(id ?? '');

  const [submitting, setSubmitting] = useState(false);
  const [payError, setPayError] = useState<string | null>(null);

  if (!currentUser) return null;

  async function handlePayNow() {
    if (!fine || submitting) return;
    setPayError(null);
    setSubmitting(true);

    try {
      const result = await createFinePayment(fine.id);
      if (!result.ok) {
        setPayError(result.message);
        return;
      }

      router.push({
        pathname: '/praktikan/pembayaran/snap',
        params: {
          fineId: fine.id,
          orderId: result.orderId,
          snapRedirectUrl: result.snapRedirectUrl,
        },
      } as Href);
    } finally {
      setSubmitting(false);
    }
  }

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
          style={({ pressed }) => [
            styles.backButton,
            pressed && styles.pressed,
          ]}
        >
          <Ikon nama="kembali" ukuran={20} warna={theme.colors.onHero} />
        </Pressable>
        <Text style={styles.topTitle}>Rincian Tagihan</Text>
      </View>

      {loading ? (
        <View style={styles.loadingWrap}>
          <ActivityIndicator size="large" color={theme.colors.primary} />
          <Text style={styles.loadingText}>Memuat rincian tagihan...</Text>
        </View>
      ) : error ? (
        <Kosong
          ikon="riwayat"
          judul="Gagal memuat tagihan"
          keterangan={error}
          aksi={{ label: 'Coba lagi', onPress: refresh }}
        />
      ) : !fine ? (
        <Kosong
          ikon="riwayat"
          judul="Tagihan tidak ditemukan"
          keterangan="Data tagihan denda tidak tersedia."
          aksi={{ label: 'Kembali ke Tagihan', onPress: handleBack }}
        />
      ) : (
        <View style={styles.content}>
          <View style={styles.card}>
            <KilauKaca />
            <View style={styles.headerRow}>
              <Text style={styles.sessionTitle}>{fine.sessionTitle}</Text>
              <PaymentBadge kind="fine" status={fine.status} />
            </View>

            <Text style={styles.amount}>{formatRupiah(fine.amount)}</Text>
            <Text style={styles.fixedNote}>Nominal denda tetap per kejadian keterlambatan</Text>

            <View style={styles.divider} />

            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>Tanggal sesi</Text>
              <Text style={styles.detailValue}>
                {fine.sessionDate ? formatTanggal(fine.sessionDate) : '—'}
              </Text>
            </View>

            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>Alasan tagihan</Text>
              <Text style={styles.detailValue}>
                {fine.reason === 'absent'
                  ? 'Tidak hadir tanpa izin'
                  : fine.lateMinutes > 0
                    ? `${Math.round(fine.lateMinutes)} menit melewati batas`
                    : 'Melewati batas toleransi'}
              </Text>
            </View>

            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>Tanggal tagihan</Text>
              <Text style={styles.detailValue}>
                {formatTimestampWIB(fine.createdAt)}
              </Text>
            </View>

            {fine.paidAt ? (
              <View style={styles.detailRow}>
                <Text style={styles.detailLabel}>Terverifikasi lunas</Text>
                <Text style={styles.detailValue}>
                  {formatTimestampWIB(fine.paidAt)}
                </Text>
              </View>
            ) : null}
          </View>

          <View style={styles.infoBox}>
            <Text style={styles.infoTitle}>Catatan status kehadiran</Text>
            <Text style={styles.infoBody}>
              Pelunasan denda hanya mengubah status pembayaran menjadi lunas dan tidak mengubah status kehadiran praktikum.
            </Text>
          </View>

          {fine.status === 'pending' ? (
            <View style={styles.pendingBox}>
              <Text style={styles.pendingTitle}>Menunggu verifikasi pembayaran</Text>
              <Text style={styles.pendingBody}>
                Status akan berubah otomatis setelah server menerima konfirmasi resmi dari Midtrans. Kamu juga bisa membuat transaksi baru bila sesi pembayaran sebelumnya belum diselesaikan.
              </Text>
            </View>
          ) : null}

          {payError ? (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{payError}</Text>
            </View>
          ) : null}

          {fine.status === 'success' ? (
            <Tombol
              label="Lihat Riwayat Pembayaran"
              panah
              onPress={() =>
                router.push('/praktikan/riwayat-pembayaran' as Href)
              }
            />
          ) : (
            <View style={styles.actions}>
              <Tombol
                label={
                  submitting
                    ? 'Menghubungkan ke Midtrans...'
                    : fine.status === 'failed' || fine.status === 'pending'
                      ? 'Bayar Ulang Sekarang'
                      : 'Bayar Sekarang'
                }
                disabled={submitting}
                panah={!submitting}
                onPress={() => void handlePayNow()}
              />
              <Tombol
                label="Lihat Riwayat Pembayaran"
                varian="lembut"
                onPress={() =>
                  router.push('/praktikan/riwayat-pembayaran' as Href)
                }
              />
            </View>
          )}
        </View>
      )}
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
      opacity: 0.75,
    },
    topTitle: {
      ...theme.typography.sectionHeading,
      color: theme.colors.onHero,
      flex: 1,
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
    content: {
      gap: theme.spacing.base,
    },
    card: {
      borderRadius: theme.radius.card,
      borderWidth: 1,
      borderColor: theme.colors.glassBorder,
      backgroundColor: theme.colors.glassCard,
      padding: theme.spacing.base,
      gap: theme.spacing.sm,
      overflow: 'hidden',
      boxShadow: theme.colors.shadow,
    },
    headerRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      justifyContent: 'space-between',
      gap: theme.spacing.sm,
    },
    sessionTitle: {
      ...theme.typography.cardTitle,
      color: theme.colors.textPrimary,
      flex: 1,
    },
    amount: {
      ...theme.typography.timeDisplay,
      color: theme.colors.primary,
      paddingTop: theme.spacing.xs,
    },
    fixedNote: {
      ...theme.typography.caption,
      color: theme.colors.textSecondary,
    },
    divider: {
      height: 1,
      backgroundColor: theme.colors.hairline,
      marginVertical: theme.spacing.xs,
    },
    detailRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      gap: theme.spacing.md,
      paddingVertical: theme.spacing.xxs,
    },
    detailLabel: {
      ...theme.typography.caption,
      color: theme.colors.textSecondary,
    },
    detailValue: {
      ...theme.typography.caption,
      fontFamily: theme.fonts.semibold,
      color: theme.colors.textPrimary,
      textAlign: 'right',
      flexShrink: 1,
    },
    infoBox: {
      borderRadius: theme.radius.block,
      backgroundColor: theme.colors.panel,
      borderWidth: 1,
      borderColor: theme.colors.border,
      padding: theme.spacing.base,
      gap: theme.spacing.xs,
    },
    infoTitle: {
      ...theme.typography.label,
      color: theme.colors.textPrimary,
    },
    infoBody: {
      ...theme.typography.caption,
      color: theme.colors.textSecondary,
    },
    pendingBox: {
      borderRadius: theme.radius.block,
      backgroundColor: theme.colors.primarySoft,
      padding: theme.spacing.base,
      gap: theme.spacing.xs,
    },
    pendingTitle: {
      ...theme.typography.label,
      color: theme.colors.primary,
    },
    pendingBody: {
      ...theme.typography.caption,
      color: theme.colors.textPrimary,
    },
    errorBox: {
      borderRadius: theme.radius.block,
      backgroundColor: theme.colors.errorSoft,
      padding: theme.spacing.md,
    },
    errorText: {
      ...theme.typography.caption,
      color: theme.colors.error,
      fontFamily: theme.fonts.medium,
    },
    actions: {
      gap: theme.spacing.sm,
    },
  });
