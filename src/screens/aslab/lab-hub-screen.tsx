import { router, type Href } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { useAuth } from '@/context/auth-context';
import { AssistantScreen } from '@/screens/asisten/components/assistant-screen';
import { AssistantText } from '@/screens/asisten/components/assistant-text';
import { AssistantTopBar } from '@/screens/asisten/components/assistant-top-bar';
import { MenuBlock } from '@/screens/asisten/components/menu-block';
import type { ScheduleIconName } from '@/screens/asisten/components/schedule-icon';
import { tokens, useThemedStyles, type Theme } from '@/theme';

type HubItem = { id: string; title: string; icon: ScheduleIconName; href: Href };

/** Tiga alur bulk insert sengaja terpisah: tidak ada satu unggahan gabungan (UAT-ASLAB-08). */
const HUB_ITEMS: HubItem[] = [
    { id: 'daftar', title: 'Daftar Lab', icon: 'formPin', href: '/aslab/lab' as Href },
    { id: 'tambah', title: 'Tambah Lab', icon: 'plus', href: '/aslab/lab/baru' as Href },
    { id: 'bulk-lab', title: 'Bulk Insert Lab', icon: 'calendarPlus', href: '/aslab/bulk/lab' as Href },
    { id: 'bulk-praktikan', title: 'Bulk Insert Praktikan', icon: 'usersPrimary', href: '/aslab/bulk/praktikan' as Href },
    { id: 'bulk-asprak', title: 'Bulk Insert Asprak', icon: 'users', href: '/aslab/bulk/asprak' as Href },
    { id: 'pindah', title: 'Pindah Lab', icon: 'arrow', href: '/aslab/transfer' as Href },
];

const menuGap = 10;

/** Hub Manajemen Lab untuk Aslab (PRD S4 8.1: /(aslab)/lab). */
export default function LabHubScreen() {
    const styles = useThemedStyles(gaya);
    const { profile } = useAuth();
    // Admin yang masuk lewat menu Lab di /asisten tetap butuh tombol kembali ke area Asisten/Admin.
    const showAdminBack = profile?.isAdmin === true;

    return (
        <AssistantScreen
            header={
                showAdminBack ? (
                    <AssistantTopBar
                        title="Manajemen Lab"
                        onBack={() => {
                            if (router.canGoBack()) router.back();
                            else router.replace('/asisten');
                        }}
                    />
                ) : undefined
            }
            edges={['top', 'left', 'right']}>
            <AssistantText variant="pageTitle" accessibilityRole="header" style={styles.pageTitle}>
                Manajemen Lab
            </AssistantText>
            <View style={styles.grid}>
                {HUB_ITEMS.map(item => (
                    <View
                        key={item.id}
                        style={[styles.cell, { paddingHorizontal: menuGap / 2, paddingBottom: menuGap }]}>
                        <MenuBlock title={item.title} icon={item.icon} onPress={() => router.push(item.href)} />
                    </View>
                ))}
            </View>
        </AssistantScreen>
    );
}

const gaya = (theme: Theme) => StyleSheet.create({
    pageTitle: { color: theme.colors.onHero, fontFamily: tokens.fonts.bold },
    grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -(menuGap / 2) },
    cell: { width: '33.333%' },
});