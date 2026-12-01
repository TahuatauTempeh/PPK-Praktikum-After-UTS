import { Stack } from 'expo-router';

/** Penjagaan peran ada di Stack.Protected (canManageLabs) pada src/app/_layout.tsx. */
export default function AslabBulkLayout() {
    return <Stack screenOptions={{ headerShown: false, animation: 'slide_from_right' }} />;
}