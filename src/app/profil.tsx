// Profil praktikan dibuka dari tombol avatar di Hero, bukan dari tab bar.
// Rute ini dijaga grup praktikan di src/app/_layout.tsx; URL tetap /profil.
import ProfilScreen from '@/screens/shared/profil-screen';

export default function ProfilPraktikan() {
  return <ProfilScreen denganKembali />;
}
