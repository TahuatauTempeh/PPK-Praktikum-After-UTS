import { Redirect, type Href } from 'expo-router';

export default function LegacyLabCreateRoute() {
    return <Redirect href={'/aslab/lab/baru' as Href} />;
}