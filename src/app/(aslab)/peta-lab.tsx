/**
 * Tab Peta untuk Aslab. Dinamai `peta-lab` (bukan `peta`) agar URL tidak bentrok dengan /peta
 * milik grup (praktikan). Membungkus PetaScreen dengan BlurTargetView agar dock Aslab punya target blur saat fokus.
 */

import { BlurTargetView } from 'expo-blur';
import { useIsFocused } from 'expo-router';
import { useEffect, useRef, type ComponentRef } from 'react';
import { StyleSheet, View } from 'react-native';

import { useReportBlurTarget } from '@/context/blur-target';
import { PetaScreen } from '@/screens/peta/peta-screen';

export default function PetaAslabRoute() {
    const focused = useIsFocused();
    const blurTarget = useRef<ComponentRef<typeof View> | null>(null);
    const reportBlurTarget = useReportBlurTarget();

    useEffect(() => {
        if (focused) reportBlurTarget(blurTarget);
    }, [focused, reportBlurTarget]);

    return (
        <BlurTargetView ref={blurTarget} style={styles.container}>
            <PetaScreen />
        </BlurTargetView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1 },
});
