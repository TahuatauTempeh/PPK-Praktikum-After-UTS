import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { useAuth } from '@/context/auth-context';
import { canManageLabs } from '@/lib/roles';
import { BarAtas } from '@/screens/shared/components/bar-atas';
import { tokens, useThemedStyles, type Theme } from '@/theme';
import { AgendaBanner } from './components/agenda-banner';
import { AssistantScreen } from './components/assistant-screen';
import { AssistantText } from './components/assistant-text';
import { MenuBlock } from './components/menu-block';
import { homeMenu, homeMenuGroups } from './home-menu';
import { type AssistantSession } from './schedule-data';
import { sapaanWIB } from './session-format';

type Props = {
    name: string;
    scheduleDate: string;
    sessions: readonly AssistantSession[];
};

const menuGap = 10;

/** Hub Asisten: bar atas (logo, peran, avatar Profil), sapaan, agenda hari aktif, dan menu berkelompok. */
export function HomeScreen({ name, scheduleDate, sessions }: Props) {
    const styles = useThemedStyles(gaya);
    const firstName = name.trim().split(/\s+/)[0] || name;
    const { profile } = useAuth();
    // Tile Lab hanya untuk yang boleh mengelola lab (Aslab/Admin); Asprak tidak melihatnya (BR-01).
    // Tile Sesi Saya hanya untuk Asprak, karena rute (asprak) dijaga peran asprak (BR-06).
    const menu = homeMenu.filter(
        item =>
            (item.id !== 'lab' || canManageLabs(profile)) &&
            (item.id !== 'sesi-saya' || profile?.role === 'asprak')
    );
    // Kelompok tanpa tile yang boleh dilihat tidak ditampilkan sama sekali.
    const kelompok = homeMenuGroups
        .map(group => ({ ...group, items: menu.filter(item => item.group === group.id) }))
        .filter(group => group.items.length > 0);

    return (
        <AssistantScreen edges={['top', 'left', 'right']}>
            <BarAtas profilHref="/asisten/profil" />

            <AssistantText variant="pageTitle" accessibilityRole="header" style={styles.pageTitle}>
                {sapaanWIB()}, {firstName}
            </AssistantText>

            <AgendaBanner
                date={scheduleDate}
                sessions={sessions}
                showNextSession
                onPress={() => router.navigate('/asisten/jadwal')}
            />

            {kelompok.map(group => (
                <View key={group.id} style={styles.menuSection}>
                    <AssistantText accessibilityRole="header" style={styles.eyebrow}>
                        {group.title}
                    </AssistantText>
                    <View style={styles.grid}>
                        {group.items.map(item => (
                            <View
                                key={item.id}
                                style={[
                                    styles.cell,
                                    { paddingHorizontal: menuGap / 2, paddingBottom: menuGap },
                                ]}
                            >
                                <MenuBlock
                                    title={item.title}
                                    icon={item.icon}
                                    onPress={() => router.navigate(item.href)}
                                />
                            </View>
                        ))}
                    </View>
                </View>
            ))}
        </AssistantScreen>
    );
}

const gaya = (theme: Theme) => StyleSheet.create({
    pageTitle: { color: theme.colors.onHero },
    menuSection: { gap: 12, marginTop: 6 },
    eyebrow: {
        fontSize: 10,
        lineHeight: 16,
        letterSpacing: 1.4,
        fontFamily: tokens.fonts.semibold,
        color: theme.colors.textSecondary,
    },
    grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -(menuGap / 2) },
    cell: { width: '33.333%' },
});