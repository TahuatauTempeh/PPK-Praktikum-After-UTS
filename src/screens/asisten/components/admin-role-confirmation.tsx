import { useRef, type ComponentRef } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { UserProfile, UserRole } from '@/types';
import { tokens, useThemedStyles, useTheme, type Theme } from '@/theme';

import { AssistantSheet } from './assistant-sheet';
import { AssistantText } from './assistant-text';
import { ScheduleIcon } from './schedule-icon';

type Props = {
  target: UserProfile;
  /** Peran tujuan. Jika kosong: praktikan <-> asprak (alur lama). */
  nextRole?: UserRole;
  onCancel: () => void;
  onConfirm: () => void;
};

const ROLE_LABELS: Record<UserRole, string> = {
  praktikan: 'Praktikan',
  asprak: 'Asisten',
  aslab: 'Aslab',
  admin: 'Admin',
};

/** Konfirmasi perubahan role pengguna oleh admin. */
export function AdminRoleConfirmation({ target, nextRole, onCancel, onConfirm }: Props) {
  const theme = useTheme();
  const styles = useThemedStyles(gaya);
  const cancelRef = useRef<ComponentRef<typeof Pressable>>(null);

  const next: UserRole = nextRole ?? (target.role === 'praktikan' ? 'asprak' : 'praktikan');
  const nextLabel = ROLE_LABELS[next];
  const currentLabel = ROLE_LABELS[target.role];
  // Cabut hak (turun peringkat) memakai gaya bahaya; pemberian hak memakai gaya utama.
  const demote = next === 'praktikan' || (target.role === 'aslab' && next === 'asprak');
  const title = `Jadikan ${nextLabel}?`;

  return (
      <AssistantSheet onCancel={onCancel} onShow={() => cancelRef.current?.focus()}>
        {closeSheet => (
            <View role="dialog" accessibilityViewIsModal accessibilityLabel={title} style={styles.dialog}>
              <View style={[styles.icon, demote ? styles.dangerIcon : styles.primaryIcon]}>
                <ScheduleIcon
                    name={demote ? 'lockDanger' : 'usersPrimary'}
                    size={24}
                    tintColor={demote ? theme.colors.error : undefined}
                />
              </View>

              <View style={styles.message}>
                <AssistantText style={styles.title} accessibilityRole="header">
                  {title}
                </AssistantText>
                <AssistantText tone="secondary">
                  {`Peran ${target.name} akan berubah dari ${currentLabel} menjadi ${nextLabel}. Perubahan ini dicatat dalam log audit.`}
                </AssistantText>
              </View>

              <View style={styles.target}>
                <AssistantText style={styles.targetName}>{target.name}</AssistantText>
                <AssistantText variant="caption" tone="secondary">
                  {target.nim ? `${target.nim} · ` : ''}{target.email}
                </AssistantText>
                <AssistantText variant="caption" tone="secondary">
                  {currentLabel} → {nextLabel}
                </AssistantText>
              </View>

              <View style={styles.actions}>
                <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Jadikan ${target.name} sebagai ${nextLabel}`}
                    onPress={() => closeSheet(onConfirm)}
                    style={({ pressed }) => [
                      styles.button,
                      demote ? styles.danger : styles.primary,
                      pressed && styles.pressed,
                    ]}
                >
                  <AssistantText variant="label" style={demote ? styles.onError : styles.onPrimary}>
                    {`Ya, jadikan ${nextLabel}`}
                  </AssistantText>
                </Pressable>

                <Pressable
                    ref={cancelRef}
                    accessibilityRole="button"
                    accessibilityLabel="Batal"
                    onPress={() => closeSheet(onCancel)}
                    style={({ pressed }) => [styles.button, styles.cancel, pressed && styles.pressed]}
                >
                  <AssistantText variant="label" tone="accent">
                    Batal
                  </AssistantText>
                </Pressable>
              </View>
            </View>
        )}
      </AssistantSheet>
  );
}

const gaya = (theme: Theme) => StyleSheet.create({
  dialog: { width: '100%', backgroundColor: 'transparent', padding: 24, gap: 20 },
  icon: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 16 },
  primaryIcon: { backgroundColor: theme.colors.primarySoft },
  dangerIcon: { backgroundColor: theme.colors.errorSoft },
  message: { gap: 9 },
  title: { fontSize: 23, lineHeight: 30, fontFamily: tokens.fonts.bold },
  target: {
    gap: 7,
    padding: 14,
    backgroundColor: theme.colors.glassSurface,
    borderWidth: 1,
    borderColor: theme.colors.glassBorder,
    borderRadius: tokens.radius.control,
  },
  targetName: { fontFamily: tokens.fonts.semibold },
  actions: { gap: 10 },
  button: {
    minHeight: 50,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderWidth: 1,
    borderRadius: tokens.radius.control,
  },
  primary: { backgroundColor: theme.colors.primaryFill, borderColor: theme.colors.primaryFill },
  danger: { backgroundColor: theme.colors.errorFill, borderColor: theme.colors.errorFill },
  cancel: { backgroundColor: theme.colors.glassSurface, borderColor: theme.colors.glassBorder },
  onPrimary: { color: theme.colors.onPrimary },
  onError: { color: theme.colors.onError },
  pressed: { opacity: 0.7 },
});