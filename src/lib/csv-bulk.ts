/**
 * csv-bulk.ts: parser CSV, deteksi delimiter, dan template unduhan untuk tiga bulk insert
 * (PRD S4 7.1, R-04). Murni: tanpa Firebase dan tanpa akses berkas, sehingga mudah diuji.
 */

import type { BulkInsertKind, BulkStagingRow } from '@/types';

export const LAB_COLUMNS = [
    'code',
    'name',
    'building',
    'floor',
    'room',
    'latitude',
    'longitude',
    'radiusMeters',
    'gracePeriodMinutes',
    'lateFineAmount',
] as const;

export const PERSON_COLUMNS = ['nim', 'name', 'email'] as const;

export type LabColumn = (typeof LAB_COLUMNS)[number];
export type PersonColumn = (typeof PERSON_COLUMNS)[number];

/** Semua nilai disimpan sebagai teks supaya bisa diedit langsung di kartu staging. */
export type LabRowData = Record<LabColumn, string>;
export type PersonRowData = Record<PersonColumn, string>;
export type BulkRowData = LabRowData | PersonRowData;

export interface BulkTemplate {
    kind: BulkInsertKind;
    fileName: string;
    columns: readonly string[];
}

export const BULK_TEMPLATES: Record<BulkInsertKind, BulkTemplate> = {
    laboratories: { kind: 'laboratories', fileName: 'template_laboratorium.csv', columns: LAB_COLUMNS },
    praktikan: { kind: 'praktikan', fileName: 'template_praktikan.csv', columns: PERSON_COLUMNS },
    asprak: { kind: 'asprak', fileName: 'template_asprak.csv', columns: PERSON_COLUMNS },
};

/** Isi berkas template: hanya baris header (koma), CRLF agar terbaca rapi di Excel. */
export function buildTemplateCsv(kind: BulkInsertKind): string {
    return `${BULK_TEMPLATES[kind].columns.join(',')}\r\n`;
}

export const CSV_INVALID_MESSAGE =
    'Format berkas tidak sesuai template. Unduh template resmi lalu coba lagi.';

/**
 * Pilih delimiter dari baris pertama yang tidak kosong: yang lebih banyak muncul di luar tanda
 * kutip menang. Seri atau tanpa pemisah memakai koma. Excel regional Indonesia memakai `;`.
 */
export function detectDelimiter(text: string): ',' | ';' {
    const firstLine = stripBom(text)
        .split(/\r\n|\n|\r/)
        .find(line => line.trim() !== '');
    if (!firstLine) return ',';

    let commas = 0;
    let semicolons = 0;
    let inQuotes = false;
    for (const char of firstLine) {
        if (char === '"') inQuotes = !inQuotes;
        else if (!inQuotes && char === ',') commas += 1;
        else if (!inQuotes && char === ';') semicolons += 1;
    }
    return semicolons > commas ? ';' : ',';
}

function stripBom(text: string): string {
    return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
}

/** Parser CSV (RFC 4180): kutip ganda, kutip di dalam kutip (""), dan baris baru di dalam kutip. */
export function parseCsv(text: string, delimiter: ',' | ';' = detectDelimiter(text)): string[][] {
    const source = stripBom(text);
    const rows: string[][] = [];
    let row: string[] = [];
    let field = '';
    let inQuotes = false;

    const endField = () => {
        row.push(field);
        field = '';
    };
    const endRow = () => {
        endField();
        rows.push(row);
        row = [];
    };

    for (let i = 0; i < source.length; i += 1) {
        const char = source[i];
        if (inQuotes) {
            if (char === '"') {
                if (source[i + 1] === '"') {
                    field += '"';
                    i += 1;
                } else {
                    inQuotes = false;
                }
            } else {
                field += char;
            }
        } else if (char === '"') {
            inQuotes = true;
        } else if (char === delimiter) {
            endField();
        } else if (char === '\n') {
            endRow();
        } else if (char === '\r') {
            if (source[i + 1] === '\n') i += 1;
            endRow();
        } else {
            field += char;
        }
    }
    if (field !== '' || row.length > 0) endRow();

    return rows.filter(cells => cells.some(cell => cell.trim() !== ''));
}

export type ParseBulkResult =
    | { ok: true; delimiter: ',' | ';'; rows: BulkStagingRow<BulkRowData>[] }
    | { ok: false; code: 'CSV_EMPTY_OR_INVALID'; message: string };

/**
 * Membaca CSV menjadi baris staging. Header harus memuat semua kolom template (huruf besar/kecil
 * dan urutan bebas, kolom tambahan diabaikan). Evaluasi kelengkapan dilakukan terpisah
 * (`evaluateRows` di bulk-staging.ts) karena butuh konteks seperti data yang sudah ada.
 */
export function parseBulkCsv(kind: BulkInsertKind, text: string): ParseBulkResult {
    const invalid: ParseBulkResult = { ok: false, code: 'CSV_EMPTY_OR_INVALID', message: CSV_INVALID_MESSAGE };
    const delimiter = detectDelimiter(text);
    const table = parseCsv(text, delimiter);
    if (table.length < 2) return invalid;

    const columns = BULK_TEMPLATES[kind].columns;
    const header = table[0].map(cell => cell.trim().toLowerCase());
    const indexByColumn = new Map<string, number>();
    for (const column of columns) {
        const index = header.indexOf(column.toLowerCase());
        if (index === -1) return invalid;
        indexByColumn.set(column, index);
    }

    const rows: BulkStagingRow<BulkRowData>[] = table.slice(1).map((cells, i) => {
        const data = Object.fromEntries(
            columns.map(column => [column, (cells[indexByColumn.get(column) ?? -1] ?? '').trim()])
        ) as BulkRowData;
        return { rowIndex: i + 1, data, missingFields: [], validationErrors: [], decision: 'pending' };
    });

    return { ok: true, delimiter, rows };
}