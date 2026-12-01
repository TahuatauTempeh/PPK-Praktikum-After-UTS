import { router, type Href } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { useAuth } from '@/context/auth-context';
import {
    evaluateRows,
    stagingReducer,
    summarizeRows,
    type EvalContext,
    type StagingAction,
    type StagingRow,
    type UserIndex,
} from '@/lib/bulk-staging';
import {
    loadActiveMemberIds,
    loadLabCodesForCourse,
    loadUserIndex,
    saveBulkLabs,
    saveBulkMembers,
    type BulkSaveSummary,
} from '@/lib/bulk-insert-service';
import { parseBulkCsv, BULK_TEMPLATES } from '@/lib/csv-bulk';
import { pickCsvText, shareTemplate } from '@/lib/csv-files';
import { filterCoursesForAslab, listenCourses } from '@/lib/course-service';
import { listenLaboratories } from '@/lib/laboratory-service';
import { canManageLabs } from '@/lib/roles';
import { AssistantScreen } from '@/screens/asisten/components/assistant-screen';
import { AssistantText } from '@/screens/asisten/components/assistant-text';
import { AssistantTopBar } from '@/screens/asisten/components/assistant-top-bar';
import { tokens, useTheme, useThemedStyles, type Theme } from '@/theme';
import type { BulkInsertKind, Course, Laboratory } from '@/types';

import { BulkStagingCard } from './bulk-staging-card';

type Props = { kind: BulkInsertKind };

const TITLES: Record<BulkInsertKind, string> = {
    laboratories: 'Bulk Insert Lab',
    praktikan: 'Bulk Insert Praktikan',
    asprak: 'Bulk Insert Asprak',
};

const SUBTITLES: Record<BulkInsertKind, string> = {
    laboratories: 'Pilih satu mata kuliah, lalu tambahkan beberapa lab sekaligus dari CSV atau satu per satu.',
    praktikan: 'Pilih laboratorium tujuan, lalu masukkan praktikan dari CSV atau satu per satu.',
    asprak: 'Pilih laboratorium tujuan, lalu tugaskan asprak dari CSV atau satu per satu.',
};

/**
 * Layar bulk insert untuk satu alur (lab / praktikan / asprak). Ketiga alur memakai komponen ini
 * tetapi punya rute, template, dan aturan sendiri; tidak ada unggahan gabungan (PRD S4 7.1).
 */
export default function BulkInsertScreen({ kind }: Props) {
    const theme = useTheme();
    const styles = useThemedStyles(gaya);
    const { profile } = useAuth();
    const isLab = kind === 'laboratories';

    const [courses, setCourses] = useState<Course[]>([]);
    const [labs, setLabs] = useState<Laboratory[]>([]);
    const [targetId, setTargetId] = useState('');
    const [rawRows, setRawRows] = useState<StagingRow[]>([]);
    const [fileInfo, setFileInfo] = useState<string | null>(null);
    const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
    const [summary, setSummary] = useState<BulkSaveSummary | null>(null);
    const [saving, setSaving] = useState(false);

    const [userIndex, setUserIndex] = useState<UserIndex | null>(null);
    const [indexLoading, setIndexLoading] = useState(!isLab);

    useEffect(() => listenCourses(setCourses), []);
    useEffect(() => (isLab ? undefined : listenLaboratories(setLabs)), [isLab]);

    useEffect(() => {
        if (isLab) return;
        let active = true;
        loadUserIndex()
            .then(index => {
                if (active) setUserIndex(index);
            })
            .catch(() => {
                if (active) setNotice({ type: 'error', text: 'Gagal memuat daftar akun. Coba lagi.' });
            })
            .finally(() => {
                if (active) setIndexLoading(false);
            });
        return () => {
            active = false;
        };
    }, [isLab]);

    const selectableCourses = useMemo(() => filterCoursesForAslab(courses, profile), [courses, profile]);
    const selectableLabs = useMemo(() => {
        const courseIds = new Set(selectableCourses.map(course => course.id));
        const isAdmin = profile?.isAdmin === true || profile?.role === 'admin';
        return labs.filter(
            lab =>
                lab.isActive &&
                (isAdmin || (profile && lab.aslabIds?.includes(profile.id)) || (lab.courseId && courseIds.has(lab.courseId)))
        );
    }, [labs, selectableCourses, profile]);

    // Konteks tujuan (kode lab yang sudah ada / anggota aktif) dimuat per tujuan; reloadKey memaksa muat ulang setelah simpan.
    const [reloadKey, setReloadKey] = useState(0);
    const [loaded, setLoaded] = useState<{ id: string; codes?: Set<string>; members?: Set<string> } | null>(null);

    useEffect(() => {
        if (!targetId) return;
        let active = true;
        const load = isLab
            ? loadLabCodesForCourse(targetId).then(codes => ({ id: targetId, codes }))
            : loadActiveMemberIds(targetId).then(members => ({ id: targetId, members }));
        load
            .then(result => {
                if (active) setLoaded(result);
            })
            .catch(() => {
                if (active) setNotice({ type: 'error', text: 'Gagal memuat data tujuan. Coba lagi.' });
            });
        return () => {
            active = false;
        };
    }, [targetId, isLab, reloadKey]);

    const memberUserIds = loaded?.id === targetId ? loaded.members : undefined;
    const existingLabCodes = loaded?.id === targetId ? loaded.codes : undefined;

    const ctx: EvalContext = useMemo(
        () => ({ userIndex, memberUserIds, existingLabCodes }),
        [userIndex, memberUserIds, existingLabCodes]
    );

    // Kelengkapan dihitung ulang setiap konteks berubah (akun dimuat, tujuan dipilih) tanpa efek.
    const rows = useMemo(() => evaluateRows(kind, rawRows, ctx), [kind, rawRows, ctx]);

    const dispatch = useCallback(
        (action: StagingAction) => {
            setSummary(null);
            // Evaluasi dulu: baris mentah belum punya missingFields, dan Accept harus ditolak untuk baris tidak lengkap.
            setRawRows(prev => stagingReducer(kind, evaluateRows(kind, prev, ctx), action, ctx));
        },
        [kind, ctx]
    );

    const counts = summarizeRows(rows);
    const target = isLab
        ? selectableCourses.find(course => course.id === targetId)
        : selectableLabs.find(lab => lab.id === targetId);
    const canSave = Boolean(target) && counts.accepted > 0 && !saving && (isLab || userIndex !== null);

    async function handleDownloadTemplate() {
        try {
            const result = await shareTemplate(kind);
            setNotice({
                type: result === 'unavailable' ? 'error' : 'success',
                text:
                    result === 'unavailable'
                        ? 'Berbagi berkas tidak tersedia di perangkat ini.'
                        : `${BULK_TEMPLATES[kind].fileName} siap: ${result === 'downloaded' ? 'terunduh' : 'dibagikan'}.`,
            });
        } catch {
            setNotice({ type: 'error', text: 'Gagal menyiapkan template. Coba lagi.' });
        }
    }

    async function handlePickFile() {
        try {
            const picked = await pickCsvText();
            if (!picked) return;
            const parsed = parseBulkCsv(kind, picked.text);
            if (!parsed.ok) {
                setNotice({ type: 'error', text: parsed.message });
                return;
            }
            setSummary(null);
            setRawRows(parsed.rows);
            setFileInfo(
                `${picked.name}: ${parsed.rows.length} baris, pemisah "${parsed.delimiter}" terdeteksi otomatis.`
            );
            setNotice(null);
        } catch {
            setNotice({ type: 'error', text: 'Gagal membaca berkas. Pastikan berkas berformat CSV.' });
        }
    }

    async function handleSave() {
        if (!canSave || !target) return;
        setSaving(true);
        setNotice(null);
        try {
            const result = isLab
                ? await saveBulkLabs(target.id, rows)
                : await saveBulkMembers(kind as 'praktikan' | 'asprak', target as Laboratory, rows, userIndex as UserIndex);
            setSummary(result);

            const savedIndexes = new Set(result.results.filter(item => item.ok).map(item => item.rowIndex));
            const failedIndexes = new Set(result.results.filter(item => !item.ok).map(item => item.rowIndex));
            setRawRows(prev =>
                prev
                    .filter(row => !savedIndexes.has(row.rowIndex))
                    .map(row => (failedIndexes.has(row.rowIndex) ? { ...row, decision: 'pending' as const } : row))
            );
            setReloadKey(key => key + 1);
        } catch (error) {
            setNotice({
                type: 'error',
                text: error instanceof Error ? error.message : 'Gagal menyimpan data.',
            });
        } finally {
            setSaving(false);
        }
    }

    const goBack = () => {
        if (router.canGoBack()) router.back();
        else router.replace('/(aslab)/lab' as Href);
    };

    if (!canManageLabs(profile)) return null;

    return (
        <AssistantScreen
            header={<AssistantTopBar onBack={goBack} title={TITLES[kind]} />}
            edges={['top', 'bottom', 'left', 'right']}
            footer={
                <View style={styles.footer}>
                    <Pressable
                        testID="bulk-simpan"
                        accessibilityRole="button"
                        accessibilityState={{ disabled: !canSave }}
                        disabled={!canSave}
                        onPress={() => void handleSave()}
                        style={({ pressed }) => [
                            styles.saveButton,
                            !canSave && styles.disabled,
                            pressed && canSave && styles.pressed,
                        ]}>
                        {saving ? <ActivityIndicator size="small" color={theme.colors.onPrimary} /> : null}
                        <AssistantText variant="label" style={styles.white}>
                            {saving ? 'Menyimpan...' : `Simpan Data Diterima (${counts.accepted})`}
                        </AssistantText>
                    </Pressable>
                </View>
            }>
            <View style={styles.titleBlock}>
                <AssistantText variant="pageTitle" accessibilityRole="header" style={styles.heroTitle}>
                    {TITLES[kind]}
                </AssistantText>
                <AssistantText variant="caption" style={styles.heroSubtitle}>
                    {SUBTITLES[kind]}
                </AssistantText>
            </View>

            <View style={styles.panel}>
                <AssistantText variant="label">{isLab ? 'Mata kuliah *' : 'Laboratorium tujuan *'}</AssistantText>
                {(isLab ? selectableCourses.length : selectableLabs.length) === 0 ? (
                    <AssistantText variant="caption" tone="secondary">
                        {isLab
                            ? 'Belum ada mata kuliah yang kamu ampu. Minta Admin menambahkan namamu pada mata kuliah.'
                            : 'Belum ada laboratorium aktif yang kamu kelola. Tambahkan lab terlebih dahulu.'}
                    </AssistantText>
                ) : (
                    <View style={styles.chips}>
                        {isLab
                            ? selectableCourses.map(course => (
                                <TargetChip
                                    key={course.id}
                                    testID={`bulk-target-${course.id}`}
                                    label={`${course.code} · ${course.name}`}
                                    selected={targetId === course.id}
                                    onPress={() => setTargetId(course.id)}
                                />
                            ))
                            : selectableLabs.map(lab => (
                                <TargetChip
                                    key={lab.id}
                                    testID={`bulk-target-${lab.id}`}
                                    label={`${lab.code} · ${lab.name}`}
                                    selected={targetId === lab.id}
                                    onPress={() => setTargetId(lab.id)}
                                />
                            ))}
                    </View>
                )}
            </View>

            <View style={styles.panel}>
                <AssistantText variant="label">Berkas CSV</AssistantText>
                <View style={styles.actionRow}>
                    <Pressable
                        testID="bulk-unduh-template"
                        accessibilityRole="button"
                        onPress={() => void handleDownloadTemplate()}
                        style={({ pressed }) => [styles.secondaryButton, pressed && styles.pressed]}>
                        <AssistantText variant="label" tone="accent">Unduh Template CSV</AssistantText>
                    </Pressable>
                    <Pressable
                        testID="bulk-pilih-file"
                        accessibilityRole="button"
                        disabled={indexLoading}
                        onPress={() => void handlePickFile()}
                        style={({ pressed }) => [
                            styles.primaryButton,
                            indexLoading && styles.disabled,
                            pressed && styles.pressed,
                        ]}>
                        <AssistantText variant="label" style={styles.white}>
                            {indexLoading ? 'Memuat akun...' : 'Pilih File CSV'}
                        </AssistantText>
                    </Pressable>
                </View>
                <Pressable
                    testID="bulk-tambah-baris"
                    accessibilityRole="button"
                    onPress={() => dispatch({ type: 'addRow' })}
                    style={({ pressed }) => [styles.linkButton, pressed && styles.pressed]}>
                    <AssistantText variant="label" tone="accent">+ Tambah satu baris (single insert)</AssistantText>
                </Pressable>
                <AssistantText variant="caption" tone="secondary">
                    Kolom template: {BULK_TEMPLATES[kind].columns.join(', ')}
                </AssistantText>
                {fileInfo ? (
                    <AssistantText variant="caption" tone="secondary" accessibilityLiveRegion="polite">
                        {fileInfo}
                    </AssistantText>
                ) : null}
            </View>

            {notice ? (
                <View
                    style={[styles.notice, notice.type === 'error' ? styles.noticeError : styles.noticeSuccess]}
                    accessibilityLiveRegion="polite">
                    <AssistantText
                        variant="caption"
                        style={notice.type === 'error' ? styles.noticeErrorText : styles.noticeSuccessText}>
                        {notice.text}
                    </AssistantText>
                </View>
            ) : null}

            {summary ? (
                <View style={styles.panel} accessibilityLiveRegion="polite" testID="bulk-ringkasan">
                    <AssistantText variant="label">
                        Hasil simpan: {summary.succeeded} berhasil, {summary.failed} gagal
                    </AssistantText>
                    {summary.results
                        .filter(item => !item.ok)
                        .map(item => (
                            <AssistantText key={item.rowIndex} variant="caption" style={styles.noticeErrorText}>
                                Baris {item.rowIndex}: {item.message}
                            </AssistantText>
                        ))}
                </View>
            ) : null}

            {rows.length > 0 ? (
                <>
                    <View style={styles.stats} testID="bulk-statistik">
                        <Stat label="Total" value={counts.total} />
                        <Stat label="Accepted" value={counts.accepted} />
                        <Stat label="Perlu Dilengkapi" value={counts.needsCompletion} />
                        <Stat label="Denied" value={counts.denied} />
                    </View>
                    <Pressable
                        accessibilityRole="button"
                        onPress={() => dispatch({ type: 'acceptAllValid' })}
                        style={({ pressed }) => [styles.linkButton, pressed && styles.pressed]}>
                        <AssistantText variant="label" tone="accent">Terima semua yang valid</AssistantText>
                    </Pressable>
                    <View style={styles.list}>
                        {rows.map(row => (
                            <BulkStagingCard
                                key={row.rowIndex}
                                kind={kind}
                                row={row}
                                disabled={saving}
                                onAction={dispatch}
                            />
                        ))}
                    </View>
                </>
            ) : (
                <AssistantText variant="caption" tone="secondary" style={styles.empty}>
                    Belum ada data. Unduh template, isi, lalu pilih berkasnya, atau tambah satu baris.
                </AssistantText>
            )}
        </AssistantScreen>
    );
}

function TargetChip({
                        label,
                        selected,
                        onPress,
                        testID,
                    }: {
    label: string;
    selected: boolean;
    onPress: () => void;
    testID: string;
}) {
    const styles = useThemedStyles(gaya);
    return (
        <Pressable
            testID={testID}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            onPress={onPress}
            style={({ pressed }) => [styles.chip, selected && styles.chipActive, pressed && styles.pressed]}>
            <AssistantText variant="label" style={selected ? styles.white : undefined}>
                {label}
            </AssistantText>
        </Pressable>
    );
}

function Stat({ label, value }: { label: string; value: number }) {
    const styles = useThemedStyles(gaya);
    return (
        <View style={styles.stat}>
            <AssistantText style={styles.statValue}>{value}</AssistantText>
            <AssistantText variant="caption" tone="secondary" style={styles.statLabel}>
                {label}
            </AssistantText>
        </View>
    );
}

const gaya = (theme: Theme) => StyleSheet.create({
    titleBlock: { gap: 2 },
    heroTitle: { color: theme.colors.onHero },
    heroSubtitle: { color: theme.colors.heroSoft },
    panel: {
        padding: 16,
        gap: 10,
        borderRadius: tokens.radius.card,
        backgroundColor: theme.colors.glassSurface,
        borderWidth: 1,
        borderColor: theme.colors.glassBorder,
    },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    chip: {
        minHeight: 44,
        justifyContent: 'center',
        paddingHorizontal: 14,
        paddingVertical: 8,
        borderRadius: tokens.radius.pill,
        borderWidth: 1,
        borderColor: theme.colors.glassBorder,
        backgroundColor: theme.colors.glassMuted,
    },
    chipActive: { backgroundColor: theme.colors.primaryFill, borderColor: theme.colors.primaryFill },
    actionRow: { flexDirection: 'row', gap: 8 },
    primaryButton: {
        flex: 1,
        minHeight: 48,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: tokens.radius.control,
        backgroundColor: theme.colors.primaryFill,
        paddingHorizontal: 12,
    },
    secondaryButton: {
        flex: 1,
        minHeight: 48,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: tokens.radius.control,
        borderWidth: 1,
        borderColor: theme.colors.primary,
        backgroundColor: theme.colors.primarySoft,
        paddingHorizontal: 12,
    },
    linkButton: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
    notice: { padding: 12, borderRadius: 14, borderWidth: 1 },
    noticeError: { backgroundColor: theme.colors.errorSoft, borderColor: theme.colors.error },
    noticeSuccess: { backgroundColor: theme.colors.primarySoft, borderColor: theme.colors.primary },
    noticeErrorText: { color: theme.colors.error, fontFamily: tokens.fonts.medium },
    noticeSuccessText: { color: theme.colors.primary, fontFamily: tokens.fonts.medium },
    stats: { flexDirection: 'row', gap: 8 },
    stat: {
        flex: 1,
        alignItems: 'center',
        gap: 2,
        paddingVertical: 10,
        borderRadius: 14,
        backgroundColor: theme.colors.glassSurface,
        borderWidth: 1,
        borderColor: theme.colors.glassBorder,
    },
    statValue: { fontSize: 18, lineHeight: 24, fontFamily: tokens.fonts.bold },
    statLabel: { fontSize: 10, lineHeight: 14, textAlign: 'center' },
    list: { gap: 12 },
    empty: { textAlign: 'center', paddingVertical: 24 },
    footer: { padding: tokens.spacing.page, paddingTop: 8 },
    saveButton: {
        minHeight: 52,
        flexDirection: 'row',
        gap: 8,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: tokens.radius.control,
        backgroundColor: theme.colors.primaryFill,
        paddingHorizontal: 18,
    },
    disabled: { opacity: 0.5 },
    white: { color: theme.colors.onPrimary },
    pressed: { opacity: 0.7 },
});