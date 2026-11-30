import { Redirect, router, type Href } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAuth } from '@/context/auth-context';
import { canManageLabs } from '@/lib/roles';
import { tokens, useTheme } from '@/theme';

/** Placeholder dashboard Aslab (Sprint 4). Dev 4 mengisi metrik; Dev 1 menambah menu lab/bulk/transfer. */
export default function AslabDashboardScreen() {
    const theme = useTheme();
    const { profile } = useAuth();

    if (!canManageLabs(profile)) return <Redirect href="/" />;

    return (
        <SafeAreaView style={[styles.root, { backgroundColor: theme.colors.background }]}>
            <View style={styles.body}>
                <Text style={[styles.title, { color: theme.colors.textPrimary }]}>Dashboard Aslab</Text>
                <Text style={{ color: theme.colors.textSecondary }}>
                    Halo, {profile?.name}. Menu lab, bulk insert, dan transfer menyusul.
                </Text>
                <Pressable
                    accessibilityRole="button"
                    onPress={() => router.push('/(aslab)/lab' as Href)}
                    style={[styles.button, { backgroundColor: theme.colors.primaryFill }]}
                >
                    <Text style={{ color: theme.colors.onPrimary, fontWeight: '600' }}>Kelola Laboratorium</Text>
                </Pressable>
            </View>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    root: { flex: 1 },
    body: { padding: tokens.spacing.page, gap: 8 },
    title: { fontSize: 22, fontWeight: '700' },
    button: { marginTop: 12, minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 14 },
});