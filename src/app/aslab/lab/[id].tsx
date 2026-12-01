import { router, useLocalSearchParams, type Href } from 'expo-router';

import LabFormScreen from '@/screens/asisten/lab/lab-form-screen';

export default function AslabLabEditRoute() {
    const { id } = useLocalSearchParams<{ id: string }>();
    const goToList = () => {
        if (router.canGoBack()) router.back();
        else router.replace('/(aslab)/lab' as Href);
    };

    return <LabFormScreen labId={id} onBack={goToList} onSaved={goToList} />;
}