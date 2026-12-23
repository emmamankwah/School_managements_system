import { describe, expect, it } from 'vitest';
import { normalizeCsvHeader, parseCsvObjects, pickCsvField } from './csv';

describe('RFC-4180 CSV parser & header normalization', () => {
  it('strips UTF-8 BOM, handles quoted commas and escaped quotes', () => {
    const csv =
      '\uFEFFStudent ID,"Full Name",Class,"Guardian Name",Phone\r\n' +
      'EP-2026-100,"Mensah, Kofi ""Junior""",JHS 1,"Mrs. Akua Mensah",024 555 0100\r\n';

    const { headers, rows } = parseCsvObjects(csv);
    expect(headers).toEqual(['student_id', 'full_name', 'class', 'guardian_name', 'phone']);
    expect(rows).toHaveLength(1);
    expect(rows[0].rowNumber).toBe(2);
    expect(pickCsvField(rows[0].values, ['student_code', 'student_id'])).toBe('EP-2026-100');
    expect(rows[0].values.full_name).toBe('Mensah, Kofi "Junior"');
    expect(rows[0].values.guardian_name).toBe('Mrs. Akua Mensah');
  });

  it('normalizes inconsistent spreadsheet column names', () => {
    expect(normalizeCsvHeader('  CA Score (%)  ')).toBe('ca_score');
    expect(normalizeCsvHeader('studentCode')).toBe('studentcode');
  });
});
