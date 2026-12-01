import { Redirect, useLocalSearchParams, type Href } from 'expo-router';

export default function LegacyLabEditRoute() {
    const { id } = useLocalSearchParams<{ id: string }>();
    return <Redirect href={`/aslab/lab/${encodeURIComponent(id ?? '')}` as Href} />;
}