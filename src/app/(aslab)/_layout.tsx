import { Stack } from 'expo-router';
import { useAuth } from '@/context/auth-context';
import { canManageLabs, homeHrefFor } from '@/lib/roles';

/** Grup rute Aslab (Sprint 4). Protected di sini sebagai defense-in-depth. */
export default function AslabLayout() {
    const { profile } = useAuth();

    return (
        <Stack.Protected guard={canManageLabs(profile)} redirectTo={homeHrefFor(profile)}>
            <Stack screenOptions={{ headerShown: false, animation: 'slide_from_right' }} />
        </Stack.Protected>
    );
}