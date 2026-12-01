import { router, type Href } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { useAuth } from '@/context/auth-context';
import { filterCoursesForAslab, listenCourses } from '@/lib/course-service';
import { listenLaboratories } from '@/lib/laboratory-service';
import { canManageLabs } from '@/lib/roles';
import { validateTransfer, type TransferMember } from '@/lib/transfer-helpers';
import { loadActiveMembers, transferMembers, type TransferSummary } from '@/lib/transfer-service';
import { AssistantScreen } from '@/screens/asisten/components/assistant-screen';
import { AssistantText } from '@/screens/asisten/components/assistant-text';
import { AssistantTopBar } from '@/screens/asisten/components/assistant-top-bar';
import { tokens, useTheme, useThemedStyles, type Theme } from '@/theme';
import type { Course, Laboratory } from '@/types';

const ROLE_LABEL: Record<string, string> = { praktikan: 'Praktikan', asprak: 'Asprak', aslab: 'Aslab' };

/** Pindah lab: pilih lab asal, anggota, dan lab tujuan. Sesi lama tidak ikut berubah. */
export default function TransferScreen() {
    const theme = useTheme();
    const styles = useThemedStyles(gaya);
    const { profile } = useAuth();

    const [courses, setCourses] = useState<Course[]>([]);
    const [labs, setLabs] = useState<Laboratory[]>([]);
    const [fromId, setFromId] = useState('');
    const [toId, setToId] = useState('');
    const [loaded, setLoaded] = useState<{ labId: string; members: TransferMember[] } | null>(null);
    const [selected, setSelected] = useState<Set<string>>(new Set());
    const [reloadKey, setReloadKey] = useState(0);
    const [saving, setSaving] = useState(false);
    const [notice, setNotice] = useState<string | null>(null);
    const [summary, setSummary] = useState<TransferSummary | null>(null);

    useEffect(() => listenCourses(setCourses), []);
    useEffect(() => listenLaboratories(setLabs), []);

    const selectableLabs = useMemo(() => {
        const courseIds = new Set(filterCoursesForAslab(courses, profile).map(course => course.id));
        const isAdmin = profile?.isAdmin === true || profile?.role === 'admin';
        return labs.filter(
            lab =>
                lab.isActive &&
                (isAdmin || (profile && lab.aslabIds?.includes(profile.id)) || (lab.courseId && courseIds.has(lab.courseId)))
        );
    }, [labs, courses, profile]);

    useEffect(() => {
        if (!fromId) return;
        let active = true;
        loadActiveMembers(fromId)
            .then(members => {
                if (active) setLoaded({ labId: fromId, members });
            })
            .catch(() => {
                if (active) setNotice('Gagal memuat anggota lab. Coba lagi.');
            });
        return () => {
            active = false;
        };
    }, [fromId, reloadKey]);

    const members = loaded?.labId === fromId ? loaded.members : [];
    const loadingMembers = Boolean(fromId) && loaded?.labId !== fromId;
    const chosen = members.filter(member => selected.has(member.userId));
    const check = validateTransfer(fromId, toId, chosen.length);
    const fromLab = selectableLabs.find(lab => lab.id === fromId);
    const toLab = selectableLabs.find(lab => lab.id === toId);
    const canTransfer = check.ok && Boolean(fromLab) && Boolean(toLab) && !saving;
    const sameLab = Boolean(fromId) && fromId === toId;

    function pickFrom(id: string) {
        setFromId(id);
        setSelected(new Set());
        setSummary(null);
        setNotice(null);
    }

    function toggle(userId: string) {
        setSelected(prev => {
            const next = new Set(prev);
            if (next.has(userId)) next.delete(userId);
            else next.add(userId);
            return next;
        });
    }

    async function handleTransfer() {
        if (!canTransfer || !fromLab || !toLab) return;
        setSaving(true);
        setNotice(null);
        try {
            const result = await transferMembers(fromLab, toLab, chosen);
            setSummary(result);
            setSelected(new Set());
            setReloadKey(key => key + 1);
        } catch (error) {
            setNotice(error instanceof Error ? error.message : 'Gagal memindahkan anggota.');
        } finally {
            setSaving(false);
        }
    }

    if (!canManageLabs(profile)) return null;

    return (
        <AssistantScreen
            header={
                <AssistantTopBar
                    title="Pindah Lab"
                    onBack={() => {
                        if (router.canGoBack()) router.back();
                        else router.replace('/(aslab)/lab' as Href);
                    }}
                />
            }
            edges={['top', 'bottom', 'left', 'right']}
            footer={
                <View style={styles.footer}>
                    <Pressable
                        testID="transfer-submit"
                        accessibilityRole="button"
                        accessibilityState={{ disabled: !canTransfer }}
                        disabled={!canTransfer}
                        onPress={() => void handleTransfer()}
                        style={({ pressed }) => [styles.submit, !canTransfer && styles.disabled, pressed && styles.pressed]}>
                        {saving ? <ActivityIndicator size="small" color={theme.colors.onPrimary} /> : null}
                        <AssistantText variant="label" style={styles.white}>
                            {saving ? 'Memindahkan...' : `Pindahkan (${chosen.length})`}
                        </AssistantText>
                    </Pressable>
                </View>
            }>
            <View style={styles.titleBlock}>
                <AssistantText variant="pageTitle" accessibilityRole="header" style={styles.heroTitle}>
                    Pindah Lab
                </AssistantText>
                <AssistantText variant="caption" style={styles.heroSubtitle}>
                    Memindahkan keanggotaan saja. Sesi dan presensi lama tetap pada lab asalnya.
                </AssistantText>
            </View>

            <View style={styles.panel}>
                <AssistantText variant="label">Lab asal *</AssistantText>
                <LabChips labs={selectableLabs} value={fromId} onPick={pickFrom} prefix="from" />
            </View>

            <View style={styles.panel}>
                <AssistantText variant="label">Lab tujuan *</AssistantText>
                <LabChips labs={selectableLabs} value={toId} onPick={setToId} prefix="to" />
                {sameLab ? (
                    <AssistantText variant="caption" style={styles.error} accessibilityLiveRegion="polite" testID="transfer-same-lab">
                        Lab asal dan lab tujuan tidak boleh sama.
                    </AssistantText>
                ) : null}
            </View>

            <View style={styles.panel}>
                <View style={styles.rowBetween}>
                    <AssistantText variant="label">Anggota yang dipindahkan</AssistantText>
                    {members.length > 0 ? (
                        <Pressable
                            accessibilityRole="button"
                            onPress={() =>
                                setSelected(
                                    selected.size === members.length ? new Set() : new Set(members.map(m => m.userId))
                                )
                            }
                            style={styles.link}>
                            <AssistantText variant="label" tone="accent">
                                {selected.size === members.length ? 'Batal pilih semua' : 'Pilih semua'}
                            </AssistantText>
                        </Pressable>
                    ) : null}
                </View>
                {!fromId ? (
                    <AssistantText variant="caption" tone="secondary">Pilih lab asal untuk melihat anggotanya.</AssistantText>
                ) : loadingMembers ? (
                    <ActivityIndicator color={theme.colors.primary} />
                ) : members.length === 0 ? (
                    <AssistantText variant="caption" tone="secondary">Lab ini belum punya anggota aktif.</AssistantText>
                ) : (
                    members.map(member => {
                        const on = selected.has(member.userId);
                        return (
                            <Pressable
                                key={member.userId}
                                testID={`transfer-member-${member.userId}`}
                                accessibilityRole="checkbox"
                                accessibilityState={{ checked: on }}
                                onPress={() => toggle(member.userId)}
                                style={({ pressed }) => [styles.member, on && styles.memberOn, pressed && styles.pressed]}>
                                <View style={[styles.box, on && styles.boxOn]}>
                                    {on ? <AssistantText style={styles.tick}>✓</AssistantText> : null}
                                </View>
                                <View style={styles.memberText}>
                                    <AssistantText variant="label" numberOfLines={1}>{member.userName || member.userEmail}</AssistantText>
                                    <AssistantText variant="caption" tone="secondary" numberOfLines={1}>
                                        {ROLE_LABEL[member.memberRole]} · {member.userNim || member.userEmail}
                                    </AssistantText>
                                </View>
                            </Pressable>
                        );
                    })
                )}
            </View>

            {notice ? (
                <AssistantText variant="caption" style={styles.error} accessibilityLiveRegion="polite">{notice}</AssistantText>
            ) : null}

            {summary ? (
                <View style={styles.panel} accessibilityLiveRegion="polite" testID="transfer-ringkasan">
                    <AssistantText variant="label">
                        Hasil: {summary.succeeded} berhasil, {summary.failed} gagal
                    </AssistantText>
                    {summary.results
                        .filter(item => !item.ok)
                        .map(item => (
                            <AssistantText key={item.userId} variant="caption" style={styles.error}>
                                {item.userName}: {item.message}
                            </AssistantText>
                        ))}
                </View>
            ) : null}
        </AssistantScreen>
    );
}

function LabChips({
                      labs,
                      value,
                      onPick,
                      prefix,
                  }: {
    labs: Laboratory[];
    value: string;
    onPick: (id: string) => void;
    prefix: string;
}) {
    const styles = useThemedStyles(gaya);
    if (labs.length === 0) {
        return <AssistantText variant="caption" tone="secondary">Belum ada laboratorium aktif yang kamu kelola.</AssistantText>;
    }
    return (
        <View style={styles.chips}>
            {labs.map(lab => {
                const on = value === lab.id;
                return (
                    <Pressable
                        key={lab.id}
                        testID={`transfer-${prefix}-${lab.id}`}
                        accessibilityRole="button"
                        accessibilityState={{ selected: on }}
                        onPress={() => onPick(lab.id)}
                        style={({ pressed }) => [styles.chip, on && styles.chipOn, pressed && styles.pressed]}>
                        <AssistantText variant="label" style={on ? styles.white : undefined}>
                            {lab.code} · {lab.name}
                        </AssistantText>
                    </Pressable>
                );
            })}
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
    rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
    link: { minHeight: 44, justifyContent: 'center' },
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
    chipOn: { backgroundColor: theme.colors.primaryFill, borderColor: theme.colors.primaryFill },
    member: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        minHeight: 56,
        padding: 10,
        borderRadius: 14,
        borderWidth: 1,
        borderColor: theme.colors.glassBorder,
    },
    memberOn: { borderColor: theme.colors.primary, backgroundColor: theme.colors.primarySoft },
    memberText: { flex: 1, minWidth: 0 },
    box: {
        width: 24,
        height: 24,
        borderRadius: 6,
        borderWidth: 2,
        borderColor: theme.colors.border,
        alignItems: 'center',
        justifyContent: 'center',
    },
    boxOn: { backgroundColor: theme.colors.primaryFill, borderColor: theme.colors.primaryFill },
    tick: { color: theme.colors.onPrimary, fontSize: 14, lineHeight: 18 },
    error: { color: theme.colors.error, fontFamily: tokens.fonts.medium },
    footer: { padding: tokens.spacing.page, paddingTop: 8 },
    submit: {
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