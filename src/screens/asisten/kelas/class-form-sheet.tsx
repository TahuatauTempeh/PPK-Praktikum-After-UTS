import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { tokens, useTheme, useThemedStyles, type Theme } from '@/theme';
import { type Course, type PracticumClass } from '@/types';

import { AssistantSheet } from '../components/assistant-sheet';
import { AssistantText } from '../components/assistant-text';
import { ScheduleIcon } from '../components/schedule-icon';

type Props = {
  initialClass: PracticumClass | null;
  /** Daftar mata kuliah yang tersedia untuk ditautkan secara opsional ke kelas. */
  courses?: readonly Course[];
  onCancel: () => void;
  onSubmit: (values: { name: string; description: string; courseId: string }) => Promise<void>;
};

/** Bottom sheet untuk menambah atau mengubah data kelas praktikum. */
export function ClassFormSheet({ initialClass, courses = [], onCancel, onSubmit }: Props) {
  const theme = useTheme();
  const styles = useThemedStyles(gaya);
  const isEditing = initialClass !== null;
  const [name, setName] = useState(initialClass?.name ?? '');
  const [description, setDescription] = useState(initialClass?.description ?? '');
  const [courseId, setCourseId] = useState(initialClass?.courseId ?? '');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const title = isEditing ? 'Edit Kelas' : 'Tambah Kelas Baru';
  const originalCourseId = initialClass?.courseId ?? '';
  const selectableCourses = useMemo(
    () => courses.filter(item => item.isActive || item.id === originalCourseId),
    [courses, originalCourseId]
  );

  async function handleSave(closeSheet: (action?: () => void) => void) {
    if (submitting) return;
    const trimmedName = name.trim();
    if (!trimmedName) {
      setError('Nama kelas wajib diisi.');
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      await onSubmit({
        name: trimmedName,
        description: description.trim(),
        courseId: courseId.trim(),
      });
      closeSheet(onCancel);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan kelas.');
      setSubmitting(false);
    }
  }

  return (
    <AssistantSheet onCancel={onCancel} onShow={() => {}}>
      {closeSheet => (
        <View style={styles.dialog} role="dialog" accessibilityViewIsModal accessibilityLabel={title}>
          <View style={styles.header}>
            <View style={styles.icon}>
              <ScheduleIcon name="calendarPlus" size={22} tintColor={theme.colors.primary} />
            </View>
            <View style={styles.heading}>
              <AssistantText style={styles.title} accessibilityRole="header">{title}</AssistantText>
              <AssistantText variant="caption" tone="secondary">
                {isEditing
                  ? 'Perbarui nama, mata kuliah, atau deskripsi kelas praktikum.'
                  : 'Buat kelas baru dan tautkan ke mata kuliah (opsional).'}
              </AssistantText>
            </View>
          </View>

          {error && (
            <View style={styles.errorBox} accessibilityLiveRegion="polite">
              <ScheduleIcon name="formError" size={16} />
              <AssistantText variant="caption" style={styles.errorText}>{error}</AssistantText>
            </View>
          )}

          <View style={styles.fields}>
            <View style={styles.field}>
              <AssistantText variant="label" style={styles.fieldLabel}>Nama Kelas *</AssistantText>
              <TextInput
                testID="kelas-nama"
                value={name}
                onChangeText={value => {
                  setName(value);
                  if (error) setError(null);
                }}
                placeholder="Contoh: Dasar Pemrograman A"
                placeholderTextColor={theme.colors.textSecondary}
                editable={!submitting}
                maxLength={80}
                style={[styles.input, error && !name.trim() && styles.inputError]}
                accessibilityLabel="Nama Kelas"
              />
            </View>

            {selectableCourses.length > 0 && (
              <View style={styles.field}>
                <AssistantText variant="label" style={styles.fieldLabel}>
                  Mata Kuliah (opsional)
                </AssistantText>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.courseChips}>
                  <Pressable
                    testID="kelas-mk-none"
                    accessibilityRole="button"
                    accessibilityLabel="Tanpa mata kuliah"
                    accessibilityState={{ selected: courseId === '' }}
                    disabled={submitting}
                    onPress={() => setCourseId('')}
                    style={({ pressed }) => [
                      styles.courseChip,
                      courseId === '' && styles.courseChipActive,
                      pressed && styles.pressed,
                    ]}>
                    <AssistantText
                      variant="caption"
                      style={[styles.courseChipText, courseId === '' && styles.white]}>
                      Tanpa mata kuliah
                    </AssistantText>
                  </Pressable>

                  {selectableCourses.map(item => {
                    const selected = courseId === item.id;
                    return (
                      <Pressable
                        key={item.id}
                        testID={`kelas-mk-${item.id}`}
                        accessibilityRole="button"
                        accessibilityLabel={`Mata kuliah ${item.code} ${item.name}${item.isActive ? '' : ', nonaktif'}`}
                        accessibilityState={{ selected }}
                        disabled={submitting}
                        onPress={() => setCourseId(item.id)}
                        style={({ pressed }) => [
                          styles.courseChip,
                          selected && styles.courseChipActive,
                          pressed && styles.pressed,
                        ]}>
                        <AssistantText
                          variant="caption"
                          style={[styles.courseChipText, selected && styles.white]}>
                          {item.code} · {item.name}
                          {item.isActive ? '' : ' (nonaktif)'}
                        </AssistantText>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              </View>
            )}

            <View style={styles.field}>
              <AssistantText variant="label" style={styles.fieldLabel}>Deskripsi</AssistantText>
              <TextInput
                testID="kelas-deskripsi"
                value={description}
                onChangeText={setDescription}
                placeholder="Ringkasan materi atau catatan kelas (opsional)"
                placeholderTextColor={theme.colors.textSecondary}
                editable={!submitting}
                multiline
                numberOfLines={3}
                maxLength={240}
                textAlignVertical="top"
                style={[styles.input, styles.textarea]}
                accessibilityLabel="Deskripsi Kelas"
              />
            </View>
          </View>

          <View style={styles.actions}>
            <Pressable
              testID="kelas-simpan"
              accessibilityRole="button"
              disabled={submitting}
              onPress={() => void handleSave(closeSheet)}
              style={({ pressed }) => [
                styles.button,
                styles.primary,
                submitting && styles.disabled,
                pressed && !submitting && styles.pressed,
              ]}>
              <AssistantText variant="label" style={styles.white}>
                {submitting ? 'Menyimpan...' : isEditing ? 'Simpan perubahan' : 'Tambah kelas'}
              </AssistantText>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              disabled={submitting}
              onPress={() => closeSheet(onCancel)}
              style={({ pressed }) => [styles.button, styles.cancel, pressed && styles.pressed]}>
              <AssistantText variant="label" tone="accent">Batal</AssistantText>
            </Pressable>
          </View>
        </View>
      )}
    </AssistantSheet>
  );
}

const gaya = (theme: Theme) => StyleSheet.create({
  dialog: { width: '100%', padding: 24, gap: 18 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  icon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: theme.colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heading: { flex: 1, gap: 4 },
  title: { fontSize: 21, lineHeight: 28, fontFamily: tokens.fonts.bold },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: 14,
    backgroundColor: theme.colors.errorSoft,
    borderWidth: 1,
    borderColor: theme.colors.error,
  },
  errorText: { flex: 1, color: theme.colors.error, fontFamily: tokens.fonts.medium },
  fields: { gap: 14 },
  field: { gap: 6 },
  fieldLabel: { fontSize: 13, lineHeight: 18 },
  courseChips: { flexDirection: 'row', gap: 8, paddingVertical: 2 },
  courseChip: {
    minHeight: 40,
    paddingHorizontal: 14,
    borderRadius: tokens.radius.pill,
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  courseChipActive: { backgroundColor: theme.colors.primaryFill, borderColor: theme.colors.primaryFill },
  courseChipText: { fontSize: 12, fontFamily: tokens.fonts.semibold, color: theme.colors.textSecondary },
  input: {
    minHeight: 48,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 16,
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
    fontFamily: tokens.fonts.regular,
    fontSize: 14,
    color: theme.colors.textPrimary,
  },
  inputError: { borderColor: theme.colors.error },
  textarea: { minHeight: 88, paddingTop: 12 },
  actions: { gap: 10, marginTop: 4 },
  button: {
    minHeight: 50,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: tokens.radius.control,
    borderWidth: 1,
    paddingHorizontal: 18,
    paddingVertical: 14,
  },
  primary: { backgroundColor: theme.colors.primaryFill, borderColor: theme.colors.primaryFill },
  cancel: { backgroundColor: theme.colors.glassSurface, borderColor: theme.colors.glassBorder },
  disabled: { opacity: 0.6 },
  white: { color: theme.colors.onPrimary },
  pressed: { opacity: 0.7 },
});
