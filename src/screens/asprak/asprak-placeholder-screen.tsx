import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { tokens, useTheme } from '@/theme';

/** Placeholder area Asprak (Sprint 4). Halaman sebenarnya dibangun Dev 2/3. */
export default function AsprakPlaceholderScreen() {
    const theme = useTheme();
    return (
        <SafeAreaView style={[styles.root, { backgroundColor: theme.colors.background }]}>
            <View style={styles.body}>
                <Text style={[styles.title, { color: theme.colors.textPrimary }]}>Area Asprak</Text>
                <Text style={{ color: theme.colors.textSecondary }}>Segera hadir.</Text>
            </View>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    root: { flex: 1 },
    body: { padding: tokens.spacing.page, gap: 8 },
    title: { fontSize: 22, fontWeight: '700' },
});