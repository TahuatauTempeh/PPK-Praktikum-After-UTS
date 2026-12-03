import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import {
  collection,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';

import { useAuth } from '@/context/auth-context';
import { useTabBarInset } from '@/context/tab-bar-inset';
import { listenAllClasses } from '@/lib/class-service';
import { listenCourses, setCourseActive } from '@/lib/course-service';
import { logActionInBatch } from '@/lib/firebase/audit';
import { toUserProfile } from '@/lib/firebase/converters';
import { mapFirebaseError } from '@/lib/firebase/errors';
import { COLLECTIONS, getDb } from '@/lib/firebase/firestore';
import { HeroCard } from '@/screens/shared/components/hero-card';
import type { Course, PracticumClass, UserProfile, UserRole } from '@/types';

import { AdminCourseSheet } from './components/admin-course-sheet';
import { AdminRoleConfirmation } from './components/admin-role-confirmation';
import { AssistantSurface } from './components/assistant-screen';
import { AssistantText } from './components/assistant-text';
import { ScheduleIcon } from './components/schedule-icon';
import {
  tokens,
  useThemedStyles,
  useTheme,
  type Theme,
} from '@/theme';

type Section = 'users' | 'courses';
type Filter = 'all' | UserRole;

const filters: readonly { value: Filter; label: string }[] = [
  { value: 'all', label: 'Semua' },
  { value: 'praktikan', label: 'Praktikan' },
  { value: 'asprak', label: 'Asprak' },
  { value: 'aslab', label: 'Aslab' },
];

const ROLE_LABELS: Record<UserRole, string> = {
  praktikan: 'Praktikan',
  asprak: 'Asprak',
  aslab: 'Aslab',
  admin: 'Admin',
};

/** Kelola pengguna & mata kuliah: peran pengguna serta penugasan Aslab pengampu mata kuliah. */
export function AdminScreen() {
  const theme = useTheme();
  const styles = useThemedStyles(gaya);
  const tabBarInset = useTabBarInset();
  const { profile } = useAuth();

  const [section, setSection] = useState<Section>('users');

  // ─── State Pengguna ───────────────────────────────────────────────────────
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState(0);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [confirmTarget, setConfirmTarget] = useState<{ user: UserProfile; nextRole?: UserRole } | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // ─── State Mata Kuliah ────────────────────────────────────────────────────
  const [courses, setCourses] = useState<Course[]>([]);
  const [classes, setClasses] = useState<PracticumClass[]>([]);
  const [coursesLoading, setCoursesLoading] = useState(true);
  const [coursesError, setCoursesError] = useState<string | null>(null);
  const [coursesRetryKey, setCoursesRetryKey] = useState(0);
  const [courseSearch, setCourseSearch] = useState('');
  const [courseSheet, setCourseSheet] = useState<{ mode: 'create' } | { mode: 'edit'; course: Course } | null>(null);
  const [courseNotice, setCourseNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [togglingCourseId, setTogglingCourseId] = useState<string | null>(null);

  useEffect(() => listenAllClasses(setClasses), []);

  useEffect(() => {
    const unsubscribe = onSnapshot(
        query(collection(getDb(), COLLECTIONS.users), orderBy('createdAt', 'desc')),
        (snapshot) => {
          setUsers(snapshot.docs.map((item) => toUserProfile(item)));
          setError(null);
          setLoading(false);
        },
        (snapshotError) => {
          setError(mapFirebaseError(snapshotError).message);
          setLoading(false);
        }
    );

    return unsubscribe;
  }, [retryKey]);

  useEffect(() => {
    const unsubscribe = listenCourses(
        (items) => {
          setCourses(items);
          setCoursesError(null);
          setCoursesLoading(false);
        },
        (message) => {
          setCoursesError(message);
          setCoursesLoading(false);
        }
    );

    return unsubscribe;
  }, [coursesRetryKey]);

  const usersById = useMemo(
      () => new Map(users.map((user) => [user.id, user])),
      [users]
  );

  const coursesByAslabId = useMemo(() => {
    const map = new Map<string, Course[]>();
    for (const course of courses) {
      if (!course.isActive) continue;
      for (const uid of course.aslabIds) {
        const list = map.get(uid) ?? [];
        list.push(course);
        map.set(uid, list);
      }
    }
    return map;
  }, [courses]);

  const classesByCourseId = useMemo(() => {
    const map = new Map<string, PracticumClass[]>();
    for (const item of classes) {
      if (!item.courseId) continue;
      const list = map.get(item.courseId) ?? [];
      list.push(item);
      map.set(item.courseId, list);
    }
    return map;
  }, [classes]);

  const visibleUsers = useMemo(() => {
    const term = search.trim().toLowerCase();

    return users.filter((user) => {
      const matchesFilter = filter === 'all' || user.role === filter;
      const matchesSearch =
          !term ||
          [user.name, user.email, user.nim].some((value) =>
              value.toLowerCase().includes(term)
          );
      return matchesFilter && matchesSearch;
    });
  }, [users, filter, search]);

  const visibleCourses = useMemo(() => {
    const term = courseSearch.trim().toLowerCase();
    if (!term) return courses;

    return courses.filter((course) => {
      const aslabNames = course.aslabIds
          .map((uid) => usersById.get(uid)?.name ?? '')
          .join(' ');
      return [course.code, course.name, course.semester, aslabNames].some((value) =>
          value.toLowerCase().includes(term)
      );
    });
  }, [courses, courseSearch, usersById]);

  const counts = useMemo(
      () => ({
        all: users.length,
        praktikan: users.filter((user) => user.role === 'praktikan').length,
        asprak: users.filter((user) => user.role === 'asprak').length,
        aslab: users.filter((user) => user.role === 'aslab').length,
        admin: users.filter((user) => user.role === 'admin').length,
      }),
      [users]
  );

  const courseCounts = useMemo(
      () => ({
        all: courses.length,
        active: courses.filter((course) => course.isActive).length,
        unassigned: courses.filter((course) => course.isActive && course.aslabIds.length === 0).length,
      }),
      [courses]
  );

  const canChange = (user: UserProfile) =>
      !!profile?.isAdmin &&
      user.id !== profile.id &&
      !user.isAdmin &&
      (user.role === 'praktikan' || user.role === 'asprak');

  /** Admin menetapkan/mencabut Aslab (PRD S4 R-05): hanya antara asprak <-> aslab. */
  const canSetAslab = (user: UserProfile) =>
      !!profile?.isAdmin &&
      user.id !== profile.id &&
      !user.isAdmin &&
      (user.role === 'asprak' || user.role === 'aslab');

  const changeRole = async (target: UserProfile, requested?: UserRole) => {
    const nextRole: UserRole = requested ?? (target.role === 'praktikan' ? 'asprak' : 'praktikan');
    const allowed = requested ? canSetAslab(target) : canChange(target);
    if (!profile?.isAdmin || !allowed) return;

    setPendingId(target.id);
    setActionError(null);

    try {
      const batch = writeBatch(getDb());
      batch.update(doc(getDb(), COLLECTIONS.users, target.id), {
        role: nextRole,
        roleUpdatedBy: profile.id,
        roleUpdatedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      logActionInBatch(
          batch,
          nextRole === 'praktikan' || (target.role === 'aslab' && nextRole === 'asprak') ? 'demote' : 'promote',
          COLLECTIONS.users,
          target.id,
          { role: target.role },
          { role: nextRole }
      );
      await batch.commit();
    } catch (changeError) {
      setActionError(mapFirebaseError(changeError).message);
    } finally {
      setPendingId(null);
    }
  };

  const toggleCourseActive = async (course: Course) => {
    if (togglingCourseId) return;
    const next = !course.isActive;
    setTogglingCourseId(course.id);
    setCourseNotice(null);

    try {
      await setCourseActive(course.id, next);
      setCourseNotice({
        type: 'success',
        text: `Mata kuliah "${course.code} · ${course.name}" ${next ? 'diaktifkan' : 'dinonaktifkan'}.`,
      });
    } catch (err) {
      setCourseNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal mengubah status mata kuliah.',
      });
    } finally {
      setTogglingCourseId(null);
    }
  };

  const screenStatus: 'loading' | 'error' | 'empty' | 'ready' = loading
      ? 'loading'
      : error
          ? 'error'
          : visibleUsers.length === 0
              ? 'empty'
              : 'ready';

  const coursesStatus: 'loading' | 'error' | 'empty' | 'ready' = coursesLoading
      ? 'loading'
      : coursesError
          ? 'error'
          : visibleCourses.length === 0
              ? 'empty'
              : 'ready';

  const metrics = section === 'users'
      ? [
          { label: 'Akun', value: loading || error ? '—' : counts.all },
          { label: 'Praktikan', value: loading || error ? '—' : counts.praktikan },
          { label: 'Asprak', value: loading || error ? '—' : counts.asprak },
          { label: 'Aslab', value: loading || error ? '—' : counts.aslab },
        ]
      : [
          { label: 'Mata kuliah', value: coursesLoading || coursesError ? '—' : courseCounts.all },
          { label: 'Aktif', value: coursesLoading || coursesError ? '—' : courseCounts.active },
          { label: 'Tanpa Aslab', value: coursesLoading || coursesError ? '—' : courseCounts.unassigned },
        ];

  const hasOpenModal = confirmTarget !== null || courseSheet !== null;

  const header = (
      <View style={styles.headerBlock}>
        <HeroCard
            backgroundColor={theme.colors.glassHero}
            watermark={<ScheduleIcon name={section === 'users' ? 'usersWhite' : 'calendarWhite'} size={126} />}
            padding={20}
            gap={12}
        >
          <AssistantText style={styles.eyebrow}>MANAJEMEN AKSES</AssistantText>
          <AssistantText variant="pageTitle" accessibilityRole="header" style={styles.heroTitle}>
            {section === 'users' ? 'Kelola pengguna' : 'Kelola mata kuliah'}
          </AssistantText>
          <View style={styles.metrics} accessibilityLiveRegion="polite">
            {metrics.map((metric, index) => (
                <View
                    key={metric.label}
                    style={[styles.metric, index < metrics.length - 1 && styles.metricDivider]}
                >
                  <AssistantText style={styles.metricValue} numberOfLines={1}>
                    {metric.value}
                  </AssistantText>
                  <AssistantText variant="caption" style={styles.metricLabel}>
                    {metric.label}
                  </AssistantText>
                </View>
            ))}
          </View>
        </HeroCard>

        <View style={styles.sectionTabs} accessibilityRole="tablist" accessibilityLabel="Bagian manajemen admin">
          <Pressable
              accessibilityRole="tab"
              accessibilityLabel={`Pengguna, ${counts.all} akun`}
              accessibilityState={{ selected: section === 'users' }}
              onPress={() => setSection('users')}
              style={({ pressed }) => [
                styles.sectionTab,
                section === 'users' && styles.sectionTabActive,
                pressed && styles.pressed,
              ]}
          >
            <AssistantText style={[styles.sectionTabLabel, section === 'users' && styles.sectionTabLabelActive]}>
              Pengguna
            </AssistantText>
            <AssistantText style={[styles.sectionTabCount, section === 'users' && styles.sectionTabCountActive]}>
              {counts.all}
            </AssistantText>
          </Pressable>

          <Pressable
              testID="admin-tab-courses"
              accessibilityRole="tab"
              accessibilityLabel={`Mata Kuliah, ${courses.length} mata kuliah`}
              accessibilityState={{ selected: section === 'courses' }}
              onPress={() => setSection('courses')}
              style={({ pressed }) => [
                styles.sectionTab,
                section === 'courses' && styles.sectionTabActive,
                pressed && styles.pressed,
              ]}
          >
            <AssistantText style={[styles.sectionTabLabel, section === 'courses' && styles.sectionTabLabelActive]}>
              Mata Kuliah
            </AssistantText>
            <AssistantText style={[styles.sectionTabCount, section === 'courses' && styles.sectionTabCountActive]}>
              {courses.length}
            </AssistantText>
          </Pressable>
        </View>

        {section === 'users' ? (
            <View style={styles.controls}>
              <TextInput
                  accessibilityLabel="Cari pengguna"
                  value={search}
                  onChangeText={setSearch}
                  placeholder="Cari nama, email, atau NIM"
                  placeholderTextColor={theme.colors.textSecondary}
                  autoCapitalize="none"
                  autoCorrect={false}
                  returnKeyType="search"
                  clearButtonMode="while-editing"
                  style={styles.search}
              />

              <View style={styles.filters} accessibilityLabel="Filter peran pengguna">
                {filters.map(({ value, label }) => {
                  const active = filter === value;
                  return (
                      <Pressable
                          key={value}
                          accessibilityRole="button"
                          accessibilityLabel={`${label}, ${counts[value]} akun`}
                          accessibilityState={{ selected: active }}
                          onPress={() => setFilter(value)}
                          style={({ pressed }) => [
                            styles.filter,
                            active && styles.filterActive,
                            pressed && styles.pressed,
                          ]}
                      >
                        <AssistantText style={[styles.filterLabel, active && styles.filterLabelActive]}>
                          {label}
                        </AssistantText>
                        <AssistantText style={[styles.filterCount, active && styles.filterCountActive]}>
                          {counts[value]}
                        </AssistantText>
                      </Pressable>
                  );
                })}
              </View>

              {actionError ? (
                  <AssistantText accessibilityRole="alert" style={styles.actionError}>
                    {actionError}
                  </AssistantText>
              ) : null}
            </View>
        ) : (
            <View style={styles.controls}>
              <View style={styles.courseToolbar}>
                <TextInput
                    accessibilityLabel="Cari mata kuliah"
                    value={courseSearch}
                    onChangeText={setCourseSearch}
                    placeholder="Cari kode, nama, semester, atau Aslab"
                    placeholderTextColor={theme.colors.textSecondary}
                    autoCapitalize="none"
                    autoCorrect={false}
                    returnKeyType="search"
                    clearButtonMode="while-editing"
                    style={[styles.search, styles.courseSearchInput]}
                />
                <Pressable
                    testID="admin-tambah-course"
                    accessibilityRole="button"
                    accessibilityLabel="Tambah mata kuliah"
                    onPress={() => {
                      setCourseNotice(null);
                      setCourseSheet({ mode: 'create' });
                    }}
                    style={({ pressed }) => [styles.addCourseButton, pressed && styles.pressed]}
                >
                  <ScheduleIcon name="plus" size={16} tintColor={theme.colors.onPrimary} />
                  <AssistantText variant="label" style={styles.white}>
                    Tambah
                  </AssistantText>
                </Pressable>
              </View>

              {courseNotice ? (
                  <View
                      accessibilityLiveRegion="polite"
                      style={[
                        styles.notice,
                        courseNotice.type === 'error' ? styles.noticeError : styles.noticeSuccess,
                      ]}
                  >
                    <AssistantText
                        variant="caption"
                        style={[
                          styles.noticeText,
                          courseNotice.type === 'error' ? styles.noticeErrorText : styles.noticeSuccessText,
                        ]}
                    >
                      {courseNotice.text}
                    </AssistantText>
                    <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Tutup pemberitahuan"
                        onPress={() => setCourseNotice(null)}
                        style={styles.noticeClose}
                    >
                      <AssistantText variant="caption" tone="secondary">Tutup</AssistantText>
                    </Pressable>
                  </View>
              ) : null}
            </View>
        )}
      </View>
  );

  const usersEmptyState =
      screenStatus === 'loading' ? (
          <View style={styles.state}>
            <ActivityIndicator color={theme.colors.primary} />
            <AssistantText tone="secondary">Memuat pengguna...</AssistantText>
          </View>
      ) : screenStatus === 'error' ? (
          <View style={styles.state} accessibilityRole="alert">
            <AssistantText style={styles.stateTitle}>Gagal memuat pengguna</AssistantText>
            <AssistantText tone="secondary" style={styles.center}>
              {error ?? 'Terjadi kesalahan.'}
            </AssistantText>
            <Pressable
                accessibilityRole="button"
                accessibilityLabel="Coba lagi memuat pengguna"
                onPress={() => {
                  setLoading(true);
                  setError(null);
                  setRetryKey((value) => value + 1);
                }}
                style={({ pressed }) => [styles.retry, pressed && styles.pressed]}
            >
              <AssistantText variant="label" style={styles.white}>
                Coba lagi
              </AssistantText>
            </Pressable>
          </View>
      ) : (
          <View style={styles.empty}>
            <View style={styles.emptyIcon}>
              <ScheduleIcon name="usersPrimary" size={34} tintColor={theme.colors.primary} />
            </View>
            <AssistantText style={styles.emptyTitle} accessibilityRole="header">
              Tidak ada pengguna
            </AssistantText>
            <AssistantText tone="secondary" style={styles.center}>
              Coba ubah kata kunci atau filter.
            </AssistantText>
          </View>
      );

  const coursesEmptyState =
      coursesStatus === 'loading' ? (
          <View style={styles.state}>
            <ActivityIndicator color={theme.colors.primary} />
            <AssistantText tone="secondary">Memuat mata kuliah...</AssistantText>
          </View>
      ) : coursesStatus === 'error' ? (
          <View style={styles.state} accessibilityRole="alert">
            <AssistantText style={styles.stateTitle}>Gagal memuat mata kuliah</AssistantText>
            <AssistantText tone="secondary" style={styles.center}>
              {coursesError ?? 'Terjadi kesalahan.'}
            </AssistantText>
            <Pressable
                accessibilityRole="button"
                accessibilityLabel="Coba lagi memuat mata kuliah"
                onPress={() => {
                  setCoursesLoading(true);
                  setCoursesError(null);
                  setCoursesRetryKey((value) => value + 1);
                }}
                style={({ pressed }) => [styles.retry, pressed && styles.pressed]}
            >
              <AssistantText variant="label" style={styles.white}>
                Coba lagi
              </AssistantText>
            </Pressable>
          </View>
      ) : (
          <View style={styles.empty}>
            <View style={styles.emptyIcon}>
              <ScheduleIcon name="calendarPlus" size={34} tintColor={theme.colors.primary} />
            </View>
            <AssistantText style={styles.emptyTitle} accessibilityRole="header">
              {courses.length === 0 ? 'Belum ada mata kuliah' : 'Tidak ditemukan'}
            </AssistantText>
            <AssistantText tone="secondary" style={styles.center}>
              {courses.length === 0
                  ? 'Tambahkan mata kuliah dan tetapkan Aslab pengampunya agar Aslab dapat membuat laboratorium.'
                  : 'Coba ubah kata kunci pencarian mata kuliah.'}
            </AssistantText>
            {courses.length === 0 ? (
                <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Tambah mata kuliah pertama"
                    onPress={() => {
                      setCourseNotice(null);
                      setCourseSheet({ mode: 'create' });
                    }}
                    style={({ pressed }) => [styles.retry, pressed && styles.pressed]}
                >
                  <AssistantText variant="label" style={styles.white}>
                    Tambah mata kuliah
                  </AssistantText>
                </Pressable>
            ) : null}
          </View>
      );

  return (
      <>
        <View
            style={styles.screen}
            aria-hidden={hasOpenModal}
            importantForAccessibility={hasOpenModal ? 'no-hide-descendants' : 'auto'}
        >
          <AssistantSurface edges={['top', 'left', 'right']}>
            <View style={styles.frame}>
              {section === 'users' ? (
                  <FlatList
                      data={screenStatus === 'ready' ? visibleUsers : []}
                      keyExtractor={(item) => item.id}
                      style={styles.listFlex}
                      contentContainerStyle={[
                        styles.list,
                        { paddingBottom: tokens.spacing.page + tabBarInset },
                      ]}
                      keyboardShouldPersistTaps="handled"
                      keyboardDismissMode="on-drag"
                      ListHeaderComponent={header}
                      ListEmptyComponent={usersEmptyState}
                      renderItem={({ item }) => {
                        const asisten = item.role !== 'praktikan';
                        const roleLabel = ROLE_LABELS[item.role];
                        const roleBackground = asisten ? theme.colors.primarySoft : theme.colors.neutralSoft;
                        const roleColor = asisten ? theme.colors.primary : theme.colors.textSecondary;
                        const pending = pendingId === item.id;
                        const managedCourses = item.role === 'aslab' ? (coursesByAslabId.get(item.id) ?? []) : null;

                        return (
                            <View style={styles.card}>
                              <View style={styles.cardInfo}>
                                <View style={styles.nameRow}>
                                  <AssistantText style={styles.name}>
                                    {item.name}
                                  </AssistantText>
                                  <View style={styles.badges}>
                                    <View style={[styles.badge, { backgroundColor: roleBackground }]}>
                                      <AssistantText style={[styles.badgeText, { color: roleColor }]}>
                                        {roleLabel}
                                      </AssistantText>
                                    </View>
                                    {item.isAdmin ? (
                                        <View style={[styles.badge, { backgroundColor: theme.colors.lime }]}>
                                          <AssistantText
                                              style={[styles.badgeText, { color: theme.colors.onLime }]}
                                          >
                                            Admin
                                          </AssistantText>
                                        </View>
                                    ) : null}
                                  </View>
                                </View>
                                <AssistantText
                                    variant="caption"
                                    tone="secondary"
                                    numberOfLines={1}
                                    style={styles.meta}
                                >
                                  {item.nim} · {item.email}
                                </AssistantText>
                                {managedCourses !== null ? (
                                    <AssistantText
                                        variant="caption"
                                        tone={managedCourses.length > 0 ? 'accent' : 'secondary'}
                                        style={styles.courseHint}
                                    >
                                      {managedCourses.length > 0
                                          ? `Mengampu: ${managedCourses.map((c) => c.code).join(', ')}`
                                          : 'Belum mengampu mata kuliah — atur di tab Mata Kuliah'}
                                    </AssistantText>
                                ) : null}
                              </View>

                              {(canChange(item) || canSetAslab(item)) ? (
                                  <View style={styles.actionsRow}>
                                    {canChange(item) ? (
                                        <Pressable
                                            accessibilityRole="button"
                                            accessibilityLabel={
                                              asisten
                                                  ? `Jadikan ${item.name} sebagai Praktikan`
                                                  : `Jadikan ${item.name} sebagai Asisten`
                                            }
                                            accessibilityState={{ disabled: pending }}
                                            disabled={pending}
                                            onPress={() => setConfirmTarget({ user: item })}
                                            style={({ pressed }) => [
                                              styles.action,
                                              {
                                                backgroundColor: pending
                                                    ? theme.colors.neutralSoft
                                                    : asisten
                                                        ? theme.colors.errorSoft
                                                        : theme.colors.primarySoft,
                                              },
                                              pressed && !pending && styles.pressed,
                                            ]}
                                        >
                                          <AssistantText
                                              style={[
                                                styles.actionText,
                                                {
                                                  color: pending
                                                      ? theme.colors.textSecondary
                                                      : asisten
                                                          ? theme.colors.error
                                                          : theme.colors.primary,
                                                },
                                              ]}
                                          >
                                            {asisten ? 'Jadikan Praktikan' : 'Jadikan Asisten'}
                                          </AssistantText>
                                        </Pressable>
                                    ) : null}

                                    {canSetAslab(item) ? (
                                        <Pressable
                                            accessibilityRole="button"
                                            accessibilityLabel={
                                              item.role === 'aslab'
                                                  ? `Jadikan ${item.name} sebagai Asprak`
                                                  : `Jadikan ${item.name} sebagai Aslab`
                                            }
                                            accessibilityState={{ disabled: pending }}
                                            disabled={pending}
                                            onPress={() =>
                                                setConfirmTarget({
                                                  user: item,
                                                  nextRole: item.role === 'aslab' ? 'asprak' : 'aslab',
                                                })
                                            }
                                            style={({ pressed }) => [
                                              styles.action,
                                              {
                                                backgroundColor: pending
                                                    ? theme.colors.neutralSoft
                                                    : item.role === 'aslab'
                                                        ? theme.colors.errorSoft
                                                        : theme.colors.primarySoft,
                                              },
                                              pressed && !pending && styles.pressed,
                                            ]}
                                        >
                                          <AssistantText
                                              style={[
                                                styles.actionText,
                                                {
                                                  color: pending
                                                      ? theme.colors.textSecondary
                                                      : item.role === 'aslab'
                                                          ? theme.colors.error
                                                          : theme.colors.primary,
                                                },
                                              ]}
                                          >
                                            {item.role === 'aslab' ? 'Jadikan Asprak' : 'Jadikan Aslab'}
                                          </AssistantText>
                                        </Pressable>
                                    ) : null}
                                  </View>
                              ) : null}
                            </View>
                        );
                      }}
                  />
              ) : (
                  <FlatList
                      data={coursesStatus === 'ready' ? visibleCourses : []}
                      keyExtractor={(item) => item.id}
                      style={styles.listFlex}
                      contentContainerStyle={[
                        styles.list,
                        { paddingBottom: tokens.spacing.page + tabBarInset },
                      ]}
                      keyboardShouldPersistTaps="handled"
                      keyboardDismissMode="on-drag"
                      ListHeaderComponent={header}
                      ListEmptyComponent={coursesEmptyState}
                      renderItem={({ item }) => {
                        const toggling = togglingCourseId === item.id;
                        const assignedLabels = item.aslabIds.map((uid) => {
                          const user = usersById.get(uid);
                          return user ? user.name : uid;
                        });
                        const linkedClasses = classesByCourseId.get(item.id) ?? [];

                        return (
                            <View style={[styles.card, !item.isActive && styles.cardInactive]}>
                              <View style={styles.cardInfo}>
                                <View style={styles.nameRow}>
                                  <AssistantText variant="caption" tone="accent" style={styles.courseCode}>
                                    {item.code}
                                    {item.semester ? ` · ${item.semester}` : ''}
                                  </AssistantText>
                                  <View
                                      style={[
                                        styles.badge,
                                        {
                                          backgroundColor: item.isActive
                                              ? theme.colors.lime
                                              : theme.colors.neutralSoft,
                                        },
                                      ]}
                                  >
                                    <AssistantText
                                        style={[
                                          styles.badgeText,
                                          {
                                            color: item.isActive
                                                ? theme.colors.onLime
                                                : theme.colors.textSecondary,
                                          },
                                        ]}
                                    >
                                      {item.isActive ? 'Aktif' : 'Nonaktif'}
                                    </AssistantText>
                                  </View>
                                </View>

                                <AssistantText style={styles.name}>{item.name}</AssistantText>

                                <View style={styles.aslabBlock}>
                                  <AssistantText variant="caption" tone="secondary">
                                    Aslab pengampu ({assignedLabels.length})
                                  </AssistantText>
                                  {assignedLabels.length > 0 ? (
                                      <View style={styles.aslabChips}>
                                        {assignedLabels.map((label, index) => (
                                            <View
                                                key={`${item.aslabIds[index]}-${index}`}
                                                style={[styles.badge, { backgroundColor: theme.colors.primarySoft }]}
                                            >
                                              <AssistantText
                                                  style={[styles.badgeText, { color: theme.colors.primary }]}
                                              >
                                                {label}
                                              </AssistantText>
                                            </View>
                                        ))}
                                      </View>
                                  ) : (
                                      <AssistantText variant="caption" style={styles.unassignedText}>
                                        Belum ada Aslab pengampu
                                      </AssistantText>
                                  )}
                                </View>

                                {linkedClasses.length > 0 ? (
                                    <View style={styles.aslabBlock}>
                                      <AssistantText variant="caption" tone="secondary">
                                        Kelas terkait ({linkedClasses.length})
                                      </AssistantText>
                                      <View style={styles.aslabChips}>
                                        {linkedClasses.map((kelas) => (
                                            <View
                                                key={kelas.id}
                                                style={[styles.badge, { backgroundColor: theme.colors.neutralSoft }]}
                                            >
                                              <AssistantText
                                                  style={[styles.badgeText, { color: theme.colors.textPrimary }]}
                                              >
                                                {kelas.name}
                                              </AssistantText>
                                            </View>
                                        ))}
                                      </View>
                                    </View>
                                ) : null}
                              </View>

                              <View style={styles.actionsRow}>
                                <Pressable
                                    accessibilityRole="button"
                                    accessibilityLabel={`Atur Aslab untuk ${item.name}`}
                                    disabled={toggling}
                                    onPress={() => {
                                      setCourseNotice(null);
                                      setCourseSheet({ mode: 'edit', course: item });
                                    }}
                                    style={({ pressed }) => [
                                      styles.action,
                                      { backgroundColor: theme.colors.primarySoft },
                                      pressed && !toggling && styles.pressed,
                                    ]}
                                >
                                  <AssistantText style={[styles.actionText, { color: theme.colors.primary }]}>
                                    Atur Aslab & detail
                                  </AssistantText>
                                </Pressable>

                                <Pressable
                                    accessibilityRole="button"
                                    accessibilityLabel={`${item.isActive ? 'Nonaktifkan' : 'Aktifkan'} ${item.name}`}
                                    accessibilityState={{ disabled: toggling }}
                                    disabled={toggling}
                                    onPress={() => void toggleCourseActive(item)}
                                    style={({ pressed }) => [
                                      styles.action,
                                      {
                                        backgroundColor: toggling
                                            ? theme.colors.neutralSoft
                                            : item.isActive
                                                ? theme.colors.errorSoft
                                                : theme.colors.neutralSoft,
                                      },
                                      pressed && !toggling && styles.pressed,
                                    ]}
                                >
                                  <AssistantText
                                      style={[
                                        styles.actionText,
                                        {
                                          color: toggling
                                              ? theme.colors.textSecondary
                                              : item.isActive
                                                  ? theme.colors.error
                                                  : theme.colors.textPrimary,
                                        },
                                      ]}
                                  >
                                    {toggling
                                        ? 'Memproses...'
                                        : item.isActive
                                            ? 'Nonaktifkan'
                                            : 'Aktifkan'}
                                  </AssistantText>
                                </Pressable>
                              </View>
                            </View>
                        );
                      }}
                  />
              )}
            </View>
          </AssistantSurface>
        </View>

        {confirmTarget ? (
            <AdminRoleConfirmation
                target={confirmTarget.user}
                nextRole={confirmTarget.nextRole}
                onCancel={() => setConfirmTarget(null)}
                onConfirm={() => {
                  const pick = confirmTarget;
                  setConfirmTarget(null);
                  if (pick) void changeRole(pick.user, pick.nextRole);
                }}
            />
        ) : null}

        {courseSheet ? (
            <AdminCourseSheet
                course={courseSheet.mode === 'edit' ? courseSheet.course : null}
                users={users}
                onCancel={() => setCourseSheet(null)}
                onSaved={(message) => {
                  setCourseSheet(null);
                  setCourseNotice({ type: 'success', text: message });
                }}
            />
        ) : null}
      </>
  );
}

const gaya = (theme: Theme) => StyleSheet.create({
  screen: { flex: 1 },
  frame: { flex: 1, width: '100%', maxWidth: 600, alignSelf: 'center' },
  listFlex: { flex: 1 },
  list: {
    flexGrow: 1,
    paddingHorizontal: tokens.spacing.page,
    paddingTop: 14,
    paddingBottom: tokens.spacing.page,
    gap: 14,
  },
  headerBlock: { gap: 14 },
  eyebrow: {
    fontSize: 10,
    lineHeight: 16,
    letterSpacing: 1.6,
    fontFamily: tokens.fonts.semibold,
    color: theme.colors.heroSoft,
  },
  heroTitle: {
    fontSize: 28,
    lineHeight: 35,
    letterSpacing: -0.8,
    color: theme.colors.onHero,
  },
  metrics: {
    marginTop: 2,
    paddingTop: 14,
    flexDirection: 'row',
    flexWrap: 'wrap',
    borderTopWidth: 1,
    borderTopColor: theme.colors.heroLine,
  },
  metric: { flex: 1, minWidth: 60, gap: 5, paddingHorizontal: 8, paddingVertical: 4 },
  metricDivider: {
    marginRight: 8,
    borderRightWidth: 1,
    borderRightColor: theme.colors.heroLine,
  },
  metricValue: {
    fontSize: 20,
    lineHeight: 28,
    fontFamily: tokens.fonts.bold,
    color: theme.colors.onHero,
    letterSpacing: -0.7,
    fontVariant: ['tabular-nums'],
  },
  metricLabel: { fontSize: 10, lineHeight: 16, color: theme.colors.heroSoft },
  sectionTabs: {
    flexDirection: 'row',
    gap: 8,
    padding: 4,
    backgroundColor: theme.colors.glassMuted,
    borderWidth: 1,
    borderColor: theme.colors.glassBorder,
    borderRadius: tokens.radius.control,
  },
  sectionTab: {
    flex: 1,
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: tokens.radius.button,
  },
  sectionTabActive: {
    backgroundColor: theme.colors.primaryFill,
  },
  sectionTabLabel: {
    fontSize: 13,
    lineHeight: 18,
    fontFamily: tokens.fonts.semibold,
    color: theme.colors.textSecondary,
  },
  sectionTabLabelActive: { color: theme.colors.onPrimary },
  sectionTabCount: {
    fontSize: 11,
    lineHeight: 16,
    fontFamily: tokens.fonts.semibold,
    color: theme.colors.textSecondary,
  },
  sectionTabCountActive: { color: theme.colors.onPrimarySoft },
  controls: { gap: 10 },
  search: {
    minHeight: 48,
    paddingHorizontal: 14,
    paddingVertical: 12,
    backgroundColor: theme.colors.glassSurface,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: tokens.radius.control,
    color: theme.colors.textPrimary,
    fontFamily: tokens.fonts.regular,
    fontSize: 14,
  },
  courseToolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  courseSearchInput: { flex: 1 },
  addCourseButton: {
    minHeight: 48,
    paddingHorizontal: 14,
    borderRadius: tokens.radius.control,
    backgroundColor: theme.colors.primaryFill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  notice: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: tokens.radius.control,
    borderWidth: 1,
  },
  noticeSuccess: { backgroundColor: theme.colors.successSoft, borderColor: theme.colors.success },
  noticeError: { backgroundColor: theme.colors.errorSoft, borderColor: theme.colors.error },
  noticeText: { flex: 1, fontFamily: tokens.fonts.medium },
  noticeSuccessText: { color: theme.colors.success },
  noticeErrorText: { color: theme.colors.error },
  noticeClose: { minHeight: 44, justifyContent: 'center' },
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  filter: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 13,
    paddingVertical: 8,
    backgroundColor: theme.colors.glassMuted,
    borderWidth: 1,
    borderColor: theme.colors.glassBorder,
    borderRadius: tokens.radius.pill,
  },
  filterActive: {
    backgroundColor: theme.colors.primaryFill,
    borderColor: theme.colors.primaryFill,
  },
  filterLabel: {
    fontSize: 12,
    lineHeight: 18,
    fontFamily: tokens.fonts.semibold,
    color: theme.colors.textSecondary,
  },
  filterLabelActive: { color: theme.colors.onPrimary },
  filterCount: {
    fontSize: 10,
    lineHeight: 16,
    fontFamily: tokens.fonts.semibold,
    color: theme.colors.textSecondary,
  },
  filterCountActive: { color: theme.colors.onPrimarySoft },
  actionError: {
    fontSize: 12,
    lineHeight: 18,
    fontFamily: tokens.fonts.medium,
    color: theme.colors.error,
  },
  card: {
    gap: 16,
    padding: 18,
    backgroundColor: theme.colors.glassSurface,
    borderWidth: 1,
    borderColor: theme.colors.glassBorder,
    borderRadius: tokens.radius.card,
    boxShadow: theme.colors.shadow,
  },
  cardInactive: { opacity: 0.78 },
  cardInfo: { gap: 5 },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  name: {
    flex: 1,
    minWidth: 0,
    fontSize: 15,
    lineHeight: 20,
    fontFamily: tokens.fonts.bold,
    letterSpacing: -0.2,
  },
  courseCode: {
    flex: 1,
    minWidth: 0,
    fontFamily: tokens.fonts.semibold,
  },
  badges: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 6,
    flexShrink: 0,
  },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: tokens.radius.pill,
  },
  badgeText: {
    fontSize: 10,
    lineHeight: 15,
    fontFamily: tokens.fonts.semibold,
  },
  meta: { fontSize: 11, lineHeight: 16 },
  courseHint: { fontSize: 11, lineHeight: 16, marginTop: 2 },
  aslabBlock: { gap: 6, marginTop: 4 },
  aslabChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  unassignedText: { color: theme.colors.error, fontFamily: tokens.fonts.medium },
  actionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  action: {
    flex: 1,
    minWidth: 140,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: tokens.radius.button,
  },
  actionText: {
    fontSize: 12,
    lineHeight: 18,
    fontFamily: tokens.fonts.semibold,
  },
  state: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    paddingVertical: 56,
  },
  stateTitle: {
    fontSize: 18,
    lineHeight: 24,
    fontFamily: tokens.fonts.bold,
    textAlign: 'center',
  },
  center: { textAlign: 'center' },
  retry: {
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
    paddingVertical: 12,
    backgroundColor: theme.colors.primaryFill,
    borderRadius: tokens.radius.control,
  },
  white: { color: theme.colors.onPrimary },
  empty: {
    alignItems: 'center',
    gap: 16,
    paddingHorizontal: 22,
    paddingVertical: 32,
  },
  emptyIcon: {
    width: 84,
    height: 84,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: tokens.radius.panel,
    backgroundColor: theme.colors.glassMuted,
  },
  emptyTitle: {
    fontSize: 20,
    lineHeight: 27,
    fontFamily: tokens.fonts.bold,
    textAlign: 'center',
  },
  pressed: { opacity: 0.75 },
});
