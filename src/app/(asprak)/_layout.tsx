import { Stack } from 'expo-router';
import { useAuth } from '@/context/auth-context';
import { canRunSessions, homeHrefFor } from '@/lib/roles';

/** Grup rute Asprak (Sprint 4). Protected di sini sebagai defense-in-depth. */
export default function AsprakLayout() {
    const { profile } = useAuth();

    return (
        <Stack.Protected guard={canRunSessions(profile)} redirectTo={homeHrefFor(profile)}>
            <Stack screenOptions={{ headerShown: false }} />
        </Stack.Protected>
    );
}