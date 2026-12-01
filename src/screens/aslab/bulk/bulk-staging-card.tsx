import { memo, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import {
    canAccept,
    FIELD_LABELS,
    rowStatus,
    type StagingAction,
    type StagingRow,
} from '@/lib/bulk-staging';
import { LAB_COLUMNS, PERSON_COLUMNS } from '@/lib/csv-bulk';
import { tokens, useTheme, useThemedStyles, type Theme } from '@/theme';
import type { BulkInsertKind } from '@/types';

import { AssistantText } from '@/screens/asisten/components/assistant-text';

type Props = {
    kind: BulkInsertKind;
    row: StagingRow;
    disabled?: boolean;
    onAction: (action: StagingAction) => void;
};

const NUMERIC_FIELDS = new Set(['latitude', 'longitude', 'radiusMeters', 'gracePeriodMinutes', 'lateFineAmount']);

/** Satu baris CSV sebagai kartu: status, isi, serta tombol Accept / Deny / Edit (PRD S4 8.2). */
function BulkStagingCardBase({ kind, row, disabled, onAction }: Props) {
    const theme = useTheme();
    const styles = useThemedStyles(gaya);
    const [editing, setEditing] = useState(false);
    const columns = kind === 'laboratories' ? LAB_COLUMNS : PERSON_COLUMNS;
    const status = rowStatus(row);

    const chip =
        row.decision === 'accepted'
            ? { label: 'Diterima', bg: theme.colors.primaryFill, fg: theme.colors.onPrimary }
            : row.decision === 'denied'
                ? { label: 'Ditolak', bg: theme.colors.neutralSoft, fg: theme.colors.textSecondary }
                : status === 'valid'
                    ? { label: 'Siap diterima', bg: theme.colors.primarySoft, fg: theme.colors.primary }
                    : status === 'incomplete'
                        ? { label: 'Perlu dilengkapi', bg: theme.colors.errorSoft, fg: theme.colors.error }
                        : { label: 'Error', bg: theme.colors.errorSoft, fg: theme.colors.error };

    const data = row.data as Record<string, string>;

    return (
        <View style={styles.card} testID={`bulk-row-${row.rowIndex}`}>
    <View style={styles.header}>
    <AssistantText style={styles.rowTitle}>Baris {row.rowIndex}</AssistantText>
    <View style={[styles.chip, { backgroundColor: chip.bg }]}>
    <AssistantText style={[styles.chipText, { color: chip.fg }]}>{chip.label}</AssistantText>
    </View>
    </View>

    {editing ? (
            <View style={styles.fields}>
                {columns.map(column => (
                        <View key={column} style={styles.field}>
                    <AssistantText variant="caption" tone="secondary">
                        {FIELD_LABELS[column] ?? column}
        {row.missingFields.includes(column) ? ' *' : ''}
        </AssistantText>
        <TextInput
        testID={`bulk-row-${row.rowIndex}-${column}`}
        value={data[column] ?? ''}
        onChangeText={value =>
        onAction({ type: 'edit', rowIndex: row.rowIndex, field: column, value })
    }
        editable={!disabled}
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType={NUMERIC_FIELDS.has(column) ? 'numbers-and-punctuation' : 'default'}
        accessibilityLabel={`${FIELD_LABELS[column] ?? column} baris ${row.rowIndex}`}
        placeholderTextColor={theme.colors.textSecondary}
        placeholder={row.missingFields.includes(column) ? 'Wajib diisi' : 'Opsional'}
        style={[styles.input, row.missingFields.includes(column) && styles.inputMissing]}
        />
        </View>
    ))}
        </View>
    ) : (
        <View style={styles.fields}>
            {columns.map(column => {
                    const value = data[column] ?? '';
                    const missing = row.missingFields.includes(column);
                    return (
                        <View key={column} style={styles.line}>
                    <AssistantText variant="caption" tone="secondary" style={styles.lineLabel}>
                        {FIELD_LABELS[column] ?? column}
                        </AssistantText>
                        <AssistantText
                    variant="caption"
                    style={[styles.lineValue, missing && styles.missing]}
                    numberOfLines={1}>
                        {value || (missing ? '(kosong, wajib)' : '-')}
                    </AssistantText>
                    </View>
                );
                })}
            </View>
    )}

    {row.validationErrors.length > 0 ? (
        <View style={styles.issues} accessibilityLiveRegion="polite">
        {row.validationErrors.map(message => (
                <AssistantText key={message} variant="caption" style={styles.issueText}>
                {message}
                </AssistantText>
    ))}
        </View>
    ) : null}
    {row.missingFields.length > 0 ? (
        <AssistantText variant="caption" style={styles.issueText}>
        Lengkapi kolom yang ditandai sebelum menerima baris ini.
    </AssistantText>
    ) : null}

    <View style={styles.actions}>
    <Pressable
        testID={`bulk-accept-${row.rowIndex}`}
    accessibilityRole="button"
    accessibilityState={{ disabled: disabled || !canAccept(row) || row.decision === 'accepted' }}
    disabled={disabled || !canAccept(row) || row.decision === 'accepted'}
    onPress={() => onAction({ type: 'accept', rowIndex: row.rowIndex })}
    style={({ pressed }) => [
        styles.button,
        styles.accept,
        (disabled || !canAccept(row) || row.decision === 'accepted') && styles.disabled,
        pressed && styles.pressed,
    ]}>
    <AssistantText variant="label" style={styles.acceptText}>Accept</AssistantText>
        </Pressable>

    {row.decision === 'denied' ? (
            <Pressable
                accessibilityRole="button"
        disabled={disabled}
        onPress={() => onAction({ type: 'reopen', rowIndex: row.rowIndex })}
        style={({ pressed }) => [styles.button, styles.neutral, pressed && styles.pressed]}>
        <AssistantText variant="label" tone="accent">Buka lagi</AssistantText>
    </Pressable>
    ) : (
        <Pressable
            testID={`bulk-deny-${row.rowIndex}`}
        accessibilityRole="button"
        disabled={disabled}
        onPress={() => onAction({ type: 'deny', rowIndex: row.rowIndex })}
        style={({ pressed }) => [styles.button, styles.deny, pressed && styles.pressed]}>
        <AssistantText variant="label" style={styles.denyText}>Deny</AssistantText>
        </Pressable>
    )}

    <Pressable
        testID={`bulk-edit-${row.rowIndex}`}
    accessibilityRole="button"
    disabled={disabled}
    onPress={() => setEditing(value => !value)}
    style={({ pressed }) => [styles.button, styles.neutral, pressed && styles.pressed]}>
    <AssistantText variant="label" tone="accent">{editing ? 'Selesai' : 'Edit'}</AssistantText>
        </Pressable>
        </View>
        </View>
);
}

export const BulkStagingCard = memo(BulkStagingCardBase);

const gaya = (theme: Theme) => StyleSheet.create({
    card: {
        padding: 16,
        gap: 10,
        borderRadius: tokens.radius.card,
        backgroundColor: theme.colors.glassSurface,
        borderWidth: 1,
        borderColor: theme.colors.glassBorder,
    },
    header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
    rowTitle: { fontSize: 14, lineHeight: 20, fontFamily: tokens.fonts.bold },
    chip: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: tokens.radius.pill },
    chipText: { fontSize: 11, lineHeight: 16, fontFamily: tokens.fonts.semibold },
    fields: { gap: 6 },
    line: { flexDirection: 'row', gap: 8 },
    lineLabel: { width: 112 },
    lineValue: { flex: 1, minWidth: 0 },
    missing: { color: theme.colors.error, fontFamily: tokens.fonts.semibold },
    field: { gap: 4 },
    input: {
        minHeight: 44,
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 14,
        backgroundColor: theme.colors.surface,
        borderWidth: 1,
        borderColor: theme.colors.border,
        fontFamily: tokens.fonts.regular,
        fontSize: 14,
        color: theme.colors.textPrimary,
    },
    inputMissing: { borderColor: theme.colors.error },
    issues: { gap: 2 },
    issueText: { color: theme.colors.error, fontFamily: tokens.fonts.medium },
    actions: { flexDirection: 'row', gap: 8, marginTop: 2 },
    button: {
        flex: 1,
        minHeight: 44,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: tokens.radius.control,
        borderWidth: 1,
        paddingHorizontal: 10,
    },
    accept: { backgroundColor: theme.colors.primaryFill, borderColor: theme.colors.primaryFill },
    acceptText: { color: theme.colors.onPrimary },
    deny: { backgroundColor: theme.colors.errorSoft, borderColor: theme.colors.error },
    denyText: { color: theme.colors.error },
    neutral: { backgroundColor: theme.colors.glassSurface, borderColor: theme.colors.glassBorder },
    disabled: { opacity: 0.45 },
    pressed: { opacity: 0.7 },
});