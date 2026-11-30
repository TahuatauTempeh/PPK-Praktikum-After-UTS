import { router, type Href } from 'expo-router';

import LabFormScreen from '@/screens/asisten/lab/lab-form-screen';

export default function AslabLabCreateRoute() {
    const goToList = () => {
        if (router.canGoBack()) router.back();
        else router.replace('/(aslab)/lab' as Href);
    };

    return <LabFormScreen onBack={goToList} onSaved={goToList} />;
}