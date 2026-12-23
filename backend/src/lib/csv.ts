/**
 * RFC-4180 CSV parser supporting quoted fields, embedded commas, escaped quotes (""),
 * UTF-8 BOM stripping, and normalized header keys for bulk school imports.
 */
export interface ParsedCsvRow {
  rowNumber: number; // 1-indexed spreadsheet row (header = 1, first data row = 2)
  values: Record<string, string>;
}

export function normalizeCsvHeader(header: string): string {
  return header
    .replace(/^\uFEFF/, '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

export function parseCsvMatrix(rawText: string): string[][] {
  const text = rawText.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];

    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field.trim());
      field = '';
    } else if (ch === '\r') {
      if (text[i + 1] === '\n') i += 1;
      row.push(field.trim());
      if (row.some((cell) => cell.length > 0)) rows.push(row);
      row = [];
      field = '';
    } else if (ch === '\n') {
      row.push(field.trim());
      if (row.some((cell) => cell.length > 0)) rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  row.push(field.trim());
  if (row.some((cell) => cell.length > 0)) {
    rows.push(row);
  }

  return rows;
}

export function parseCsvObjects(rawText: string): { headers: string[]; rows: ParsedCsvRow[] } {
  const matrix = parseCsvMatrix(rawText);
  if (matrix.length === 0) {
    return { headers: [], rows: [] };
  }

  const headers = matrix[0].map(normalizeCsvHeader);
  const rows: ParsedCsvRow[] = [];

  for (let i = 1; i < matrix.length; i += 1) {
    const cells = matrix[i];
    const values: Record<string, string> = {};
    for (let col = 0; col < headers.length; col += 1) {
      const key = headers[col];
      if (!key) continue;
      values[key] = (cells[col] ?? '').trim();
    }
    rows.push({ rowNumber: i + 1, values });
  }

  return { headers, rows };
}

export function pickCsvField(row: Record<string, string>, aliases: readonly string[]): string {
  for (const alias of aliases) {
    const val = row[alias];
    if (val !== undefined && val.trim() !== '') {
      return val.trim();
    }
  }
  return '';
}
