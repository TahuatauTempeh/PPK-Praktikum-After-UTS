/**
 * MidtransSnapScreen: halaman WebView pembayaran Midtrans Snap Sandbox (Sprint 4 - Dev 4).
 *
 * Aturan keamanan (FR-PAY-06 / UAT-PAY-03):
 * Redirect atau penutupan WebView TIDAK PERNAH menandai pembayaran sebagai lunas.
 * Status hanya berubah saat listener Firestore (`useFineDetail`) menerima pembaruan
 * terverifikasi SHA-512 dari webhook backend.
 */

import { router, useLocalSearchParams, type Href } from 'expo-router';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import WebView from 'react-native-webview';

import { useFineDetail } from '@/hooks/use-payments';
import { Ikon } from '@/screens/praktikan/components/ikon';
import { Tombol } from '@/screens/praktikan/components/tombol';
import { PaymentBadge } from '@/screens/praktikan/tagihan/payment-badge';
import { useTheme, useThemedStyles, type Theme } from '@/theme';

function isAllowedSnapUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export default function MidtransSnapScreen() {
  const { fineId, orderId, snapRedirectUrl } = useLocalSearchParams<{
    fineId?: string;
    orderId?: string;
    snapRedirectUrl?: string;
  }>();
  const theme = useTheme();
  const styles = useThemedStyles(createStyles);
  const { fine } = useFineDetail(fineId ?? '');

  const [webLoading, setWebLoading] = useState(true);
  const [webError, setWebError] = useState(false);

  const safeUrl =
    typeof snapRedirectUrl === 'string' && isAllowedSnapUrl(snapRedirectUrl)
      ? snapRedirectUrl
      : null;

  const fineStatus = fine?.status ?? 'pending';

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right', 'bottom']}>
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Tutup halaman pembayaran"
          onPress={() => router.back()}
          style={({ pressed }) => [styles.backButton, pressed && styles.pressed]}
        >
          <Ikon nama="kembali" ukuran={20} warna={theme.colors.textPrimary} />
        </Pressable>
        <View style={styles.headerText}>
          <Text style={styles.headerTitle}>Pembayaran Midtrans</Text>
          {orderId ? (
            <Text style={styles.headerSubtitle} numberOfLines={1}>
              Order {orderId}
            </Text>
          ) : null}
        </View>
        <PaymentBadge kind="fine" status={fineStatus} />
      </View>

      {fineStatus === 'success' ? (
        <View style={styles.statusBannerSuccess}>
          <Text style={styles.statusBannerTitle}>Pembayaran terverifikasi berhasil</Text>
          <Text style={styles.statusBannerBody}>
            Server telah menerima konfirmasi lunas dari Midtrans. Status kehadiran praktikum tetap tidak berubah.
          </Text>
          <Tombol
            label="Buka Riwayat Pembayaran"
            panah
            onPress={() =>
              router.replace('/praktikan/riwayat-pembayaran' as Href)
            }
          />
        </View>
      ) : fineStatus === 'failed' ? (
        <View style={styles.statusBannerFailed}>
          <Text style={styles.statusBannerTitleError}>
            Pembayaran gagal atau kedaluwarsa
          </Text>
          <Text style={styles.statusBannerBody}>
            Kembali ke detail tagihan untuk membuat transaksi pembayaran ulang.
          </Text>
          <Tombol
            label="Kembali ke Detail Tagihan"
            onPress={() => router.back()}
          />
        </View>
      ) : (
        <View style={styles.waitingBanner}>
          <Text style={styles.waitingText}>
            Menunggu verifikasi pembayaran dari server. Setelah membayar di Midtrans Sandbox, status akan diperbarui otomatis oleh webhook.
          </Text>
        </View>
      )}

      {!safeUrl ? (
        <View style={styles.centerBox}>
          <Text style={styles.errorTitle}>URL pembayaran tidak valid</Text>
          <Text style={styles.errorBody}>
            Kembali ke rincian tagihan lalu coba buat transaksi ulang.
          </Text>
          <Tombol label="Kembali" onPress={() => router.back()} />
        </View>
      ) : Platform.OS === 'web' ? (
        <View style={styles.webContainer}>
          <View style={styles.webActionRow}>
            <Tombol
              label="Buka Midtrans Snap di Tab Baru"
              varian="lembut"
              onPress={() => void Linking.openURL(safeUrl)}
            />
          </View>
          <iframe
            title="Pembayaran Midtrans Snap Sandbox"
            src={safeUrl}
            style={webIframeStyle}
          />
        </View>
      ) : (
        <View style={styles.webviewWrap}>
          {webError ? (
            <View style={styles.centerBox}>
              <Text style={styles.errorTitle}>Halaman Midtrans gagal dimuat</Text>
              <Text style={styles.errorBody}>
                Periksa koneksi internet lalu coba kembali.
              </Text>
              <Tombol
                label="Buka di Browser"
                onPress={() => void Linking.openURL(safeUrl)}
              />
            </View>
          ) : (
            <>
              <WebView
                source={{ uri: safeUrl }}
                style={styles.webview}
                javaScriptEnabled
                domStorageEnabled
                onLoadStart={() => {
                  setWebLoading(true);
                  setWebError(false);
                }}
                onLoadEnd={() => setWebLoading(false)}
                onError={() => {
                  setWebLoading(false);
                  setWebError(true);
                }}
              />
              {webLoading ? (
                <View style={styles.loadingOverlay} pointerEvents="none">
                  <ActivityIndicator size="large" color={theme.colors.primary} />
                  <Text style={styles.loadingText}>Memuat Midtrans Snap...</Text>
                </View>
              ) : null}
            </>
          )}
        </View>
      )}
    </SafeAreaView>
  );
}

const webIframeStyle: React.CSSProperties = {
  width: '100%',
  height: '100%',
  border: 'none',
  flex: 1,
};

const createStyles = (theme: Theme) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: theme.colors.background,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.sm,
      paddingHorizontal: theme.spacing.base,
      paddingVertical: theme.spacing.sm,
      backgroundColor: theme.colors.surface,
      borderBottomWidth: 1,
      borderBottomColor: theme.colors.border,
    },
    backButton: {
      minWidth: 44,
      minHeight: 44,
      borderRadius: theme.radius.pill,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.colors.softSurface,
    },
    pressed: {
      opacity: 0.75,
    },
    headerText: {
      flex: 1,
    },
    headerTitle: {
      ...theme.typography.label,
      color: theme.colors.textPrimary,
    },
    headerSubtitle: {
      ...theme.typography.tiny,
      color: theme.colors.textSecondary,
    },
    waitingBanner: {
      backgroundColor: theme.colors.primarySoft,
      paddingHorizontal: theme.spacing.base,
      paddingVertical: theme.spacing.sm,
    },
    waitingText: {
      ...theme.typography.caption,
      color: theme.colors.textPrimary,
    },
    statusBannerSuccess: {
      backgroundColor: theme.colors.successSoft,
      padding: theme.spacing.base,
      gap: theme.spacing.sm,
      borderBottomWidth: 1,
      borderBottomColor: theme.colors.border,
    },
    statusBannerFailed: {
      backgroundColor: theme.colors.errorSoft,
      padding: theme.spacing.base,
      gap: theme.spacing.sm,
      borderBottomWidth: 1,
      borderBottomColor: theme.colors.border,
    },
    statusBannerTitle: {
      ...theme.typography.label,
      color: theme.colors.success,
    },
    statusBannerTitleError: {
      ...theme.typography.label,
      color: theme.colors.error,
    },
    statusBannerBody: {
      ...theme.typography.caption,
      color: theme.colors.textPrimary,
    },
    webviewWrap: {
      flex: 1,
      position: 'relative',
    },
    webview: {
      flex: 1,
    },
    webContainer: {
      flex: 1,
    },
    webActionRow: {
      padding: theme.spacing.sm,
      backgroundColor: theme.colors.panel,
    },
    loadingOverlay: {
      position: 'absolute',
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.colors.background,
      gap: theme.spacing.sm,
    },
    loadingText: {
      ...theme.typography.caption,
      color: theme.colors.textSecondary,
    },
    centerBox: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      padding: theme.spacing.page,
      gap: theme.spacing.md,
    },
    errorTitle: {
      ...theme.typography.cardTitle,
      color: theme.colors.textPrimary,
      textAlign: 'center',
    },
    errorBody: {
      ...theme.typography.body,
      color: theme.colors.textSecondary,
      textAlign: 'center',
    },
  });
