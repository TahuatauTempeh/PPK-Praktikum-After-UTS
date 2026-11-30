import { Redirect, type Href } from 'expo-router';

/** Rute lama (Sprint 3). Manajemen lab sekarang milik Aslab: /(aslab)/lab. */
export default function LegacyLabListRoute() {
    return <Redirect href={'/(aslab)/lab' as Href} />;
}