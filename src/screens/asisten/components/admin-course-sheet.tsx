import { useMemo, useRef, useState, type ComponentRef } from 'react';
import { Pressable, StyleSheet, Switch, TextInput, View } from 'react-native';

import {
  COURSE_LIMITS,
  getCourseFieldErrors,
  type CourseField,
  type CourseFieldErrors,
} from '@/lib/course-helpers';
import { createCourse, updateCourse } from '@/lib/course-service';
import { tokens, useTheme, useThemedStyles, type Theme } from '@/theme';
import type { Course, UserProfile } from '@/types';

import { AssistantSheet, type CloseSheet } from './assistant-sheet';
import { AssistantText } from './assistant-text';
import { ScheduleIcon } from './schedule-icon';

type Props = {
  /** Kosong berarti mode tambah; terisi berarti mode ubah & atur Aslab pengampu. */
  course: Course | null;
  /** Semua pengguna di sistem, dipakai untuk memilih akun Aslab pengampu. */
  users: readonly UserProfile[];
  onCancel: () => void;
  onSaved: (message: string) => void;
};

/** Sheet tambah/ubah mata kuliah dan penugasan Aslab pengampu (Admin). */
export function AdminCourseSheet({ course, users, onCancel, onSaved }: Props) {
  const theme = useTheme();
  const styles = useThemedStyles(gaya);
  const cancelRef = useRef<ComponentRef<typeof Pressable>>(null);
  const isEditing = course !== null;

  const [code, setCode] = useState(course?.code ?? '');
  const [name, setName] = useState(course?.name ?? '');
  const [semester, setSemester] = useState(course?.semester ?? '');
  const [selectedAslabIds, setSelectedAslabIds] = useState<string[]>(course?.aslabIds ?? []);
  const [isActive, setIsActive] = useState(course?.isActive ?? true);
  const [errors, setErrors] = useState<CourseFieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Tampilkan semua akun Aslab, plus akun lain yang kebetulan masih tercantum di course.aslabIds agar bisa dicabut.
  const selectableAslabs = useMemo(() => {
    const assigned = new Set(course?.aslabIds ?? []);
    return users
      .filter(user => user.role === 'aslab' || assigned.has(user.id))
      .sort((a, b) => a.name.localeCompare(b.name, 'id'));
  }, [users, course]);

  const title = isEditing ? 'Atur mata kuliah' : 'Tambah mata kuliah';

  function clearFieldError(field: CourseField) {
    if (errors[field]) setErrors(prev => ({ ...prev, [field]: undefined }));
    if (formError) setFormError(null);
  }

  function toggleAslab(uid: string) {
    setSelectedAslabIds(prev => (prev.includes(uid) ? prev.filter(id => id !== uid) : [...prev, uid]));
    if (formError) setFormError(null);
  }

  async function handleSave(closeSheet: CloseSheet) {
    if (saving) return;
    const input = { code, name, semester, aslabIds: selectedAslabIds };
    const fieldErrors = getCourseFieldErrors(input);
    setErrors(fieldErrors);
    if (Object.keys(fieldErrors).length > 0) {
      setFormError('Periksa kembali isian yang ditandai.');
      return;
    }

    setSaving(true);
    setFormError(null);
    try {
      if (course) {
        const updated = await updateCourse(course.id, { ...input, isActive });
        closeSheet(() => onSaved(`Mata kuliah "${updated.code} · ${updated.name}" diperbarui.`));
      } else {
        const created = await createCourse(input);
        closeSheet(() => onSaved(`Mata kuliah "${created.code} · ${created.name}" ditambahkan.`));
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal menyimpan mata kuliah.');
      setSaving(false);
    }
  }

  return (
    <AssistantSheet onCancel={onCancel} onShow={() => cancelRef.current?.focus()}>
      {closeSheet => (
        <View role="dialog" accessibilityViewIsModal accessibilityLabel={title} style={styles.dialog}>
          <View style={styles.headerRow}>
            <View style={styles.icon}>
              <ScheduleIcon name="calendarPlus" size={24} tintColor={theme.colors.primary} />
            </View>
            <View style={styles.headerText}>
              <AssistantText style={styles.title} accessibilityRole="header">
                {title}
              </AssistantText>
              <AssistantText variant="caption" tone="secondary">
                {isEditing
                  ? 'Ubah informasi mata kuliah dan tentukan Aslab pengampunya.'
                  : 'Buat mata kuliah lalu pilih Aslab yang berhak mengelola laboratoriumnya.'}
              </AssistantText>
            </View>
          </View>

          {formError ? (
            <View style={styles.errorBox} accessibilityRole="alert">
              <AssistantText variant="caption" style={styles.errorText}>
                {formError}
              </AssistantText>
            </View>
          ) : null}

          <View style={styles.form}>
            <View style={styles.field}>
              <AssistantText variant="label" style={styles.fieldLabel}>
                Kode mata kuliah *
              </AssistantText>
              <TextInput
                testID="course-kode"
                accessibilityLabel="Kode mata kuliah"
                value={code}
                onChangeText={value => {
                  setCode(value);
                  clearFieldError('code');
                }}
                placeholder="Contoh: IF201"
                placeholderTextColor={theme.colors.textSecondary}
                autoCapitalize="characters"
                autoCorrect={false}
                maxLength={COURSE_LIMITS.code}
                editable={!saving}
                style={[styles.input, errors.code && styles.inputError]}
              />
              {errors.code ? (
                <AssistantText variant="caption" style={styles.errorText} accessibilityLiveRegion="polite">
                  {errors.code}
                </AssistantText>
              ) : null}
            </View>

            <View style={styles.field}>
              <AssistantText variant="label" style={styles.fieldLabel}>
                Nama mata kuliah *
              </AssistantText>
              <TextInput
                testID="course-nama"
                accessibilityLabel="Nama mata kuliah"
                value={name}
                onChangeText={value => {
                  setName(value);
                  clearFieldError('name');
                }}
                placeholder="Contoh: Basis Data"
                placeholderTextColor={theme.colors.textSecondary}
                maxLength={COURSE_LIMITS.name}
                editable={!saving}
                style={[styles.input, errors.name && styles.inputError]}
              />
              {errors.name ? (
                <AssistantText variant="caption" style={styles.errorText} accessibilityLiveRegion="polite">
                  {errors.name}
                </AssistantText>
              ) : null}
            </View>

            <View style={styles.field}>
              <AssistantText variant="label" style={styles.fieldLabel}>
                Semester *
              </AssistantText>
              <TextInput
                testID="course-semester"
                accessibilityLabel="Semester"
                value={semester}
                onChangeText={value => {
                  setSemester(value);
                  clearFieldError('semester');
                }}
                placeholder="Contoh: 2026/2027-Ganjil"
                placeholderTextColor={theme.colors.textSecondary}
                maxLength={COURSE_LIMITS.semester}
                editable={!saving}
                style={[styles.input, errors.semester && styles.inputError]}
              />
              {errors.semester ? (
                <AssistantText variant="caption" style={styles.errorText} accessibilityLiveRegion="polite">
                  {errors.semester}
                </AssistantText>
              ) : null}
            </View>

            <View style={styles.field}>
              <AssistantText variant="label" style={styles.fieldLabel}>
                Aslab pengampu ({selectedAslabIds.length} dipilih)
              </AssistantText>
              {selectableAslabs.length === 0 ? (
                <View style={styles.emptyBox}>
                  <AssistantText variant="caption" tone="secondary">
                    Belum ada akun Aslab. Ubah peran akun menjadi Aslab di tab Pengguna terlebih dahulu.
                  </AssistantText>
                </View>
              ) : (
                <View style={styles.aslabList}>
                  {selectableAslabs.map(user => {
                    const checked = selectedAslabIds.includes(user.id);
                    return (
                      <Pressable
                        key={user.id}
                        accessibilityRole="checkbox"
                        accessibilityLabel={`Aslab ${user.name}`}
                        accessibilityState={{ checked, disabled: saving }}
                        disabled={saving}
                        onPress={() => toggleAslab(user.id)}
                        style={({ pressed }) => [
                          styles.aslabRow,
                          checked && styles.aslabRowSelected,
                          pressed && !saving && styles.pressed,
                        ]}
                      >
                        <View style={styles.aslabInfo}>
                          <AssistantText style={styles.aslabName}>{user.name}</AssistantText>
                          <AssistantText variant="caption" tone="secondary" numberOfLines={1}>
                            {user.nim ? `${user.nim} · ` : ''}
                            {user.email}
                            {user.role !== 'aslab' ? ` (${user.role})` : ''}
                          </AssistantText>
                        </View>
                        <View style={[styles.pickPill, checked && styles.pickPillSelected]}>
                          <AssistantText
                            variant="caption"
                            style={[styles.pickPillText, checked && styles.pickPillTextSelected]}
                          >
                            {checked ? 'Terpilih' : 'Pilih'}
                          </AssistantText>
                        </View>
                      </Pressable>
                    );
                  })}
                </View>
              )}
            </View>

            {isEditing ? (
              <View style={styles.switchRow}>
                <View style={styles.switchText}>
                  <AssistantText variant="label">Mata kuliah aktif</AssistantText>
                  <AssistantText variant="caption" tone="secondary">
                    Mata kuliah nonaktif tidak muncul di pilihan pembuatan laboratorium.
                  </AssistantText>
                </View>
                <Switch
                  value={isActive}
                  onValueChange={setIsActive}
                  disabled={saving}
                  accessibilityLabel="Mata kuliah aktif"
                />
              </View>
            ) : null}
          </View>

          <View style={styles.actions}>
            <Pressable
              testID="course-simpan"
              accessibilityRole="button"
              accessibilityLabel={isEditing ? 'Simpan perubahan mata kuliah' : 'Simpan mata kuliah baru'}
              accessibilityState={{ disabled: saving }}
              disabled={saving}
              onPress={() => void handleSave(closeSheet)}
              style={({ pressed }) => [
                styles.button,
                styles.primary,
                saving && styles.disabled,
                pressed && !saving && styles.pressed,
              ]}
            >
              <AssistantText variant="label" style={styles.onPrimary}>
                {saving ? 'Menyimpan...' : 'Simpan'}
              </AssistantText>
            </Pressable>

            <Pressable
              ref={cancelRef}
              accessibilityRole="button"
              accessibilityLabel="Batal"
              disabled={saving}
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
  dialog: { width: '100%', backgroundColor: 'transparent', padding: 24, gap: 18 },
  headerRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  icon: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 16,
    backgroundColor: theme.colors.primarySoft,
  },
  headerText: { flex: 1, gap: 4 },
  title: { fontSize: 21, lineHeight: 27, fontFamily: tokens.fonts.bold },
  errorBox: {
    padding: 12,
    borderRadius: tokens.radius.control,
    backgroundColor: theme.colors.errorSoft,
    borderWidth: 1,
    borderColor: theme.colors.error,
  },
  errorText: { color: theme.colors.error, fontFamily: tokens.fonts.medium },
  form: { gap: 12 },
  field: { gap: 6 },
  fieldLabel: { fontSize: 13, lineHeight: 18 },
  input: {
    minHeight: 46,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: tokens.radius.control,
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
    fontFamily: tokens.fonts.regular,
    fontSize: 14,
    color: theme.colors.textPrimary,
  },
  inputError: { borderColor: theme.colors.error },
  emptyBox: {
    padding: 12,
    borderRadius: tokens.radius.control,
    backgroundColor: theme.colors.glassSurface,
    borderWidth: 1,
    borderColor: theme.colors.glassBorder,
  },
  aslabList: { gap: 8 },
  aslabRow: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: tokens.radius.control,
    backgroundColor: theme.colors.glassSurface,
    borderWidth: 1,
    borderColor: theme.colors.glassBorder,
  },
  aslabRowSelected: {
    backgroundColor: theme.colors.primarySoft,
    borderColor: theme.colors.primary,
  },
  aslabInfo: { flex: 1, minWidth: 0, gap: 2 },
  aslabName: { fontSize: 14, lineHeight: 19, fontFamily: tokens.fonts.semibold },
  pickPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: tokens.radius.pill,
    backgroundColor: theme.colors.neutralSoft,
  },
  pickPillSelected: { backgroundColor: theme.colors.primaryFill },
  pickPillText: { fontSize: 11, fontFamily: tokens.fonts.semibold, color: theme.colors.textSecondary },
  pickPillTextSelected: { color: theme.colors.onPrimary },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingTop: 4 },
  switchText: { flex: 1, gap: 2 },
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
  cancel: { backgroundColor: theme.colors.glassSurface, borderColor: theme.colors.glassBorder },
  disabled: { opacity: 0.6 },
  onPrimary: { color: theme.colors.onPrimary },
  pressed: { opacity: 0.7 },
});
