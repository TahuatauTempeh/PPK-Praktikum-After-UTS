import { Stack } from 'expo-router';

/** Grup rute Aslab (Sprint 4). Penjagaan peran ada di Stack.Protected pada src/app/_layout.tsx. */
export default function AslabLayout() {
    return <Stack screenOptions={{ headerShown: false, animation: 'slide_from_right' }} />;
}