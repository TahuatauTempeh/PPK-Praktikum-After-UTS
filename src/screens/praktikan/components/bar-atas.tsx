/**
 * BarAtas: baris paling atas halaman tab praktikan. Logo Chrona di kiri, chip peran dan
 * avatar huruf depan di kanan. Avatar membuka Profil, karena Profil tidak lagi menjadi tab.
 * Sengaja berdiri sendiri di atas Hero (bukan di dalam kartunya) supaya tidak menumpuk
 * dengan judul dan watermark.
 */

import { Image } from 'expo-image';
import { router } from 'expo-router';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useAuth } from '@/context/auth-context';
import { fonts, typography, useTheme } from '@/theme';

const LOGO = require('@/assets/brand/chrona-logo-dark.svg');
// Rasio viewBox logo 884 x 241.
const TINGGI_LOGO = 36;
const LEBAR_LOGO = Math.round((TINGGI_LOGO * 884) / 241);

function hurufDepan(nama: string | undefined): string {
  const huruf = nama?.trim().charAt(0);
  return huruf ? huruf.toLocaleUpperCase('id-ID') : '?';
}

export function BarAtas() {
  const theme = useTheme();
  const { profile } = useAuth();

  return (
    <View style={styles.bar}>
      {/* Varian dark (tinta terang) dipakai di kedua tema: puncak halaman selalu biru tua. */}
      <View style={styles.judul}>
        <Image
          source={LOGO}
          contentFit="contain"
          accessible
          accessibilityRole="image"
          accessibilityLabel="Chrona"
          style={styles.logo}
        />
      </View>
      {/* Chip memakai kaca hero yang gelap: pojok kanan atas latar terlalu terang untuk teks putih. */}
      <View style={[styles.chip, { backgroundColor: theme.colors.glassHero }]}>
        <Text style={[typography.caption, styles.chipTeks, { color: theme.colors.onHero }]}>Praktikan</Text>
      </View>
      <Pressable
        onPress={() => router.push('/profil')}
        accessibilityRole="button"
        accessibilityLabel="Buka profil"
        hitSlop={4}
        style={({ pressed }) => [
          styles.avatar,
          { backgroundColor: theme.colors.onHero, boxShadow: theme.colors.shadow },
          pressed && styles.ditekan,
        ]}
      >
        {/* primaryFill, bukan primary: primary mode gelap terlalu terang di atas putih (2,1:1) */}
        <Text style={[typography.label, styles.huruf, { color: theme.colors.primaryFill }]}>
          {hurufDepan(profile?.name)}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 },
  judul: { flex: 1, alignItems: 'flex-start' },
  logo: { width: LEBAR_LOGO, height: TINGGI_LOGO },
  chip: { borderRadius: 999, paddingHorizontal: 12, paddingVertical: 4 },
  chipTeks: { fontFamily: fonts.semibold },
  avatar: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  huruf: { fontFamily: fonts.bold },
  ditekan: { opacity: 0.7 },
});
