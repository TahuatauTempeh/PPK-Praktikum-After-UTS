/**
 * csv-files.ts: pilih berkas CSV dan bagikan/unduh template (Dev 1, Sprint 4).
 * Satu-satunya tempat yang menyentuh expo-document-picker, expo-file-system, dan expo-sharing.
 * Logika parsing ada di csv-bulk.ts supaya bisa diuji tanpa modul native.
 */

import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';

import { BULK_TEMPLATES, buildTemplateCsv } from '@/lib/csv-bulk';
import type { BulkInsertKind } from '@/types';

export interface PickedCsv {
    name: string;
    text: string;
}

/** Membuka pemilih berkas dan membaca isinya sebagai teks; null bila dibatalkan. */
export async function pickCsvText(): Promise<PickedCsv | null> {
    const result = await DocumentPicker.getDocumentAsync({
        type: [
            'text/csv',
            'text/comma-separated-values',
            'application/csv',
            'application/vnd.ms-excel',
            'text/plain',
        ],
        copyToCacheDirectory: true,
        multiple: false,
    });
    if (result.canceled || result.assets.length === 0) return null;

    const asset = result.assets[0];
    const text =
        Platform.OS === 'web'
            ? asset.file
                ? await asset.file.text()
                : await (await fetch(asset.uri)).text()
            : await new File(asset.uri).text();
    return { name: asset.name, text };
}

export type TemplateShareResult = 'shared' | 'downloaded' | 'unavailable';

/** Web: unduh lewat tautan sementara. Native: tulis ke cache lalu buka lembar berbagi. */
export async function shareTemplate(kind: BulkInsertKind): Promise<TemplateShareResult> {
    const { fileName } = BULK_TEMPLATES[kind];
    const csv = buildTemplateCsv(kind);

    if (Platform.OS === 'web') {
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = fileName;
        document.body.appendChild(anchor);
        anchor.click();
        document.body.removeChild(anchor);
        URL.revokeObjectURL(url);
        return 'downloaded';
    }

    const file = new File(Paths.cache, fileName);
    if (file.exists) file.delete();
    file.create();
    file.write(csv);

    if (!(await Sharing.isAvailableAsync())) return 'unavailable';
    await Sharing.shareAsync(file.uri, {
        mimeType: 'text/csv',
        UTI: 'public.comma-separated-values-text',
        dialogTitle: `Simpan ${fileName}`,
    });
    return 'shared';
}