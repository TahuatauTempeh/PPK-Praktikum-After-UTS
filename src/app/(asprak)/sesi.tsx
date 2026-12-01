import { router, type Href } from 'expo-router';

import SesiSayaScreen from '@/screens/asprak/sesi-saya-screen';

export default function SesiSayaRoute() {
  return (
    <SesiSayaScreen
      onOpen={(id) => router.push(`/asprak/sesi/${id}` as Href)}
      onBack={() => {
        if (router.canGoBack()) router.back();
        else router.replace('/asisten');
      }}
    />
  );
}
