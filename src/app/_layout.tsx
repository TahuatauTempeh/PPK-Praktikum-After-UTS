import {
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
    useFonts,
} from '@expo-google-fonts/inter';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';

import { ErrorState } from '@/components/ErrorState';
import { LoadingState } from '@/components/LoadingState';
import { ToastContainer } from '@/components/Toast';
import { AuthProvider, useAuth } from '@/context/auth-context';
import { NotificationProvider } from '@/context/notification-context';
import { SessionProvider } from '@/context/session-context';
import { ThemePreferenceProvider } from '@/context/theme-context';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { missingFirebaseEnvKeys } from '@/lib/firebase/app';
import { canManageLabs, canRunSessions, homeHrefFor } from '@/lib/roles';

// Tahan splash screen sampai font Inter dan status autentikasi awal selesai dimuat
void SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
    // Muat varian font Inter sebelum merender navigator utama
    const [loaded, error] = useFonts({
        Inter_400Regular,
        Inter_500Medium,
        Inter_600SemiBold,
        Inter_700Bold,
    });

    if (!loaded && !error) return null;

    return (
        <ThemePreferenceProvider>
            <ThemedRoot />
        </ThemePreferenceProvider>
    );
}

// Susun provider global dari luar ke dalam:
// Auth -> Notifikasi (butuh Auth) -> Session -> Tema -> Navigator + ToastContainer
function ThemedRoot() {
    const colorScheme = useColorScheme();

    return (
        <AuthProvider>
            <NotificationProvider>
                <SessionProvider>
                    <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
                        <StatusBar style={colorScheme === 'dark' ? 'light' : 'dark'} />
                        <RootNavigator />
                        <ToastContainer />
                    </ThemeProvider>
                </SessionProvider>
            </NotificationProvider>
        </AuthProvider>
    );
}

function RootNavigator() {
    const { status, profile, profileError, signOut, refreshProfile } = useAuth();

    // Tutup splash screen begitu pengecekan sesi awal selesai
    useEffect(() => {
        if (status !== 'loading') {
            void SplashScreen.hideAsync();
        }
    }, [status]);

    // Guard awal: hentikan navigasi jika variabel .env Firebase belum lengkap
    if (missingFirebaseEnvKeys.length > 0) {
        return (
            <ErrorState
                title="Konfigurasi Firebase belum lengkap"
                message={`Isi variabel berikut di .env: ${missingFirebaseEnvKeys.join(', ')}`}
            />
        );
    }

    if (status === 'loading') {
        return <LoadingState message="Memuat sesi..." />;
    }

    if (status === 'error') {
        return (
            <ErrorState
                title="Gagal memuat profil"
                message={profileError?.message ?? 'Terjadi kesalahan.'}
                onRetry={refreshProfile}
                secondaryLabel="Keluar"
                onSecondary={signOut}
            />
        );
    }

    if (status === 'profile-missing') {
        return (
            <ErrorState
                title="Profil tidak ditemukan"
                message="Akun ini belum memiliki profil. Hubungi admin."
                secondaryLabel="Keluar"
                onSecondary={signOut}
            />
        );
    }

    // Stack.Protected mengunci grup rute berdasarkan peran user yang sedang login;
    // pengguna yang belum login otomatis diarahkan ke (auth), sedangkan yang sudah login
    // hanya bisa mengakses rute sesuai rolenya.
    return (
        <Stack screenOptions={{ headerShown: false }}>
            <Stack.Protected guard={!profile} redirectTo={homeHrefFor(profile)}>
                <Stack.Screen name="(auth)" options={{ animation: 'slide_from_right' }} />
            </Stack.Protected>

            <Stack.Protected guard={profile?.role === 'praktikan'} redirectTo={homeHrefFor(profile)}>
                <Stack.Screen name="(praktikan)" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="praktikan/sesi/[id]" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="praktikan/presensi/[id]" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="praktikan/tagihan/[id]" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="praktikan/pembayaran/snap" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="praktikan/riwayat-pembayaran" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="profil" options={{ animation: 'slide_from_right' }} />
            </Stack.Protected>

            <Stack.Protected
                guard={canRunSessions(profile)}
                redirectTo={homeHrefFor(profile)}
            >
                <Stack.Screen name="asisten/(tabs)" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="asisten/sesi/[id]" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="asisten/kelas/index" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="asisten/peserta/index" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="asisten/atur-sesi/index" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="asisten/peta" options={{ animation: 'slide_from_right' }} />
            </Stack.Protected>

            <Stack.Protected guard={canManageLabs(profile)} redirectTo={homeHrefFor(profile)}>
                <Stack.Screen name="(aslab)" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="aslab/lab" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="aslab/bulk" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="aslab/transfer" options={{ animation: 'slide_from_right' }} />
            </Stack.Protected>

            <Stack.Protected guard={profile?.role === 'asprak'} redirectTo={homeHrefFor(profile)}>
                <Stack.Screen name="(asprak)" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="asprak/sesi/[id]" options={{ animation: 'slide_from_right' }} />
            </Stack.Protected>

            <Stack.Screen name="index" />
        </Stack>
    );
}