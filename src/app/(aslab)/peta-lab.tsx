/**
 * Tab Peta untuk Aslab. Dinamai `peta-lab` (bukan `peta`) agar URL tidak bentrok dengan /peta
 * milik grup (praktikan). Membungkus PetaScreen dengan BlurTargetView agar dock Aslab punya target blur saat fokus.
 */

import { BlurTargetView } from 'expo-blur';
import { router, useIsFocused, type Href } from 'expo-router';
import { useEffect, useRef, type ComponentRef } from 'react';
import { StyleSheet, View } from 'react-native';

import { useReportBlurTarget } from '@/context/blur-target';
import { PetaScreen, type KelolaLabPeta } from '@/screens/peta/peta-screen';

// Aslab mengelola lab langsung dari peta: Tambah dan Ubah lab memakai form lab Aslab yang sama
// dengan tab Lab. Lab dinonaktifkan dari form (tidak dihapus), lalu hilang dari peta.
const kelolaLab: KelolaLabPeta = {
    onTambah: () => router.push('/aslab/lab/baru' as Href),
    onUbah: (labId) => router.push({ pathname: '/aslab/lab/[id]', params: { id: labId } } as Href),
};

export default function PetaAslabRoute() {
    const focused = useIsFocused();
    const blurTarget = useRef<ComponentRef<typeof View> | null>(null);
    const reportBlurTarget = useReportBlurTarget();

    useEffect(() => {
        if (focused) reportBlurTarget(blurTarget);
    }, [focused, reportBlurTarget]);

    return (
        <BlurTargetView ref={blurTarget} style={styles.container}>
            <PetaScreen kelolaLab={kelolaLab} />
        </BlurTargetView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1 },
});
