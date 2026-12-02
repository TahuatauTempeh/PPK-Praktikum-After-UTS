import { router, Tabs, type Href } from 'expo-router';
import { useWindowDimensions } from 'react-native';

import { TAB_TRANSITION_SPEC, tabSlideInterpolator } from '@/constants/tab-transition';
import { BlurTargetProvider } from '@/context/blur-target';
import { TabBarInsetProvider } from '@/context/tab-bar-inset';
import { AssistantNavigation, type AssistantTab } from '@/screens/asisten/components/assistant-navigation';
import { useTheme } from '@/theme';

/** Tab Aslab: Dashboard, Lab (hub Manajemen Lab), Peta, dan Profil (keluar, tema, notifikasi). */
const ASLAB_TABS: readonly AssistantTab[] = ['dashboard', 'lab', 'peta', 'profile'];

const ROUTES: Partial<Record<AssistantTab, string>> = {
    dashboard: '/(aslab)/dashboard',
    lab: '/(aslab)/lab',
    peta: '/(aslab)/peta-lab',
    profile: '/(aslab)/akun',
};

const TAB_BY_ROUTE: Record<string, AssistantTab> = {
    dashboard: 'dashboard',
    lab: 'lab',
    'peta-lab': 'peta',
    akun: 'profile',
};

/**
 * Grup rute Aslab (Sprint 4). Penjagaan peran ada di Stack.Protected pada src/app/_layout.tsx.
 * Halaman turunan (`aslab/lab/*`, `aslab/bulk/*`, `aslab/transfer`) tetap berupa stack di luar tab ini.
 */
export default function AslabLayout() {
    const theme = useTheme();
    const { width } = useWindowDimensions();

    return (
        <TabBarInsetProvider>
            <BlurTargetProvider>
                <Tabs
                    backBehavior="history"
                    tabBar={({ state }) => {
                        const routeName = state.routes[state.index]?.name ?? 'dashboard';
                        const active = TAB_BY_ROUTE[routeName] ?? 'dashboard';
                        return (
                            <AssistantNavigation
                                active={active}
                                tabs={ASLAB_TABS}
                                onNavigate={tab => router.navigate((ROUTES[tab] ?? '/(aslab)/dashboard') as Href)}
                            />
                        );
                    }}
                    screenOptions={{
                        headerShown: false,
                        sceneStyle: { backgroundColor: theme.colors.background },
                        transitionSpec: TAB_TRANSITION_SPEC,
                        sceneStyleInterpolator: tabSlideInterpolator(width),
                    }}>
                    <Tabs.Screen name="dashboard" />
                    <Tabs.Screen name="lab" />
                    <Tabs.Screen name="peta-lab" />
                    <Tabs.Screen name="akun" />
                </Tabs>
            </BlurTargetProvider>
        </TabBarInsetProvider>
    );
}