import { router, useLocalSearchParams, type Href } from 'expo-router';

import SesiDetailScreen from '@/screens/asprak/sesi-detail-screen';

export default function SesiAsprakRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <SesiDetailScreen
      sessionId={id}
      onBack={() => {
        if (router.canGoBack()) router.back();
        else router.replace('/(asprak)/sesi' as Href);
      }}
    />
  );
}
