import { Redirect, type Href } from 'expo-router';

/** Beranda Asprak diarahkan ke Sesi Saya (Sprint 4, Dev 2). */
export default function AsprakBerandaRoute() {
  return <Redirect href={'/(asprak)/sesi' as Href} />;
}
