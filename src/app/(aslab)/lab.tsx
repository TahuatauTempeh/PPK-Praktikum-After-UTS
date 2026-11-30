import { router, type Href } from 'expo-router';

import LabListScreen from '@/screens/asisten/lab/lab-list-screen';

/** Daftar lab kelolaan Aslab (PRD S4 8.1). Tambah dan ubah ada di /aslab/lab/*. */
export default function AslabLabListRoute() {
    return (
        <LabListScreen
            onBack={() => {
                if (router.canGoBack()) router.back();
                else router.replace('/(aslab)/dashboard' as Href);
            }}
            onAdd={() => router.push('/aslab/lab/baru' as Href)}
            onEdit={labId => router.push(`/aslab/lab/${encodeURIComponent(labId)}` as Href)}
        />
    );
}