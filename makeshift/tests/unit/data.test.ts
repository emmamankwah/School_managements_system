import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SETTINGS,
  MAX_REPORT_SNAPSHOTS,
  MAX_SETTINGS_AUDIT,
  SEED_DB,
  hydrateDb,
  sanitizeSettings,
} from '../../src/data';

describe('hydrateDb resilience', () => {
  it('falls back to seed DB on null, primitives, arrays, invalid JSON, and empty object', () => {
    for (const input of [null, undefined, 123, '{{{invalid', 'null', '[]', []]) {
      const db = hydrateDb(input);
      expect(db.students.length).toBe(SEED_DB.students.length);
      expect(db.fees.length).toBe(SEED_DB.fees.length);
      expect(db.settings.profile.schoolName).toBe(DEFAULT_SETTINGS.profile.schoolName);
    }

    const partial = hydrateDb({});
    expect(partial.students.length).toBe(SEED_DB.students.length);
    expect(partial.results.length).toBe(SEED_DB.results.length);
    expect(partial.reportSnapshots).toEqual([]);
    expect(partial.settingsAudit.length).toBe(SEED_DB.settingsAudit.length);
  });

  it('sanitizes malformed fee, result, payment, and student records without NaN or negative currency', () => {
    const db = hydrateDb({
      students: [
        null,
        'corrupt',
        { id: 'S-1', name: 'Bad Student', class: 'JHS 1', attendance: 'NaN%', status: 'Active' },
        { id: 'S-2', name: 'Over 100', class: 'JHS 2', attendance: '250%', status: 'Active' },
      ],
      fees: [
        {
          id: 'F1',
          name: 'Bad Fee',
          class: 'JHS 1',
          term: 'Term 1',
          amount: 'GHS NaN',
          paid: 'GHS -999',
          balance: 'garbage',
          status: 'Overdue',
        },
        {
          id: 'F2',
          name: 'Neg Fee',
          class: 'JHS 2',
          term: 'Term 1',
          amount: -500,
          paid: -200,
          balance: -300,
          status: 'WeirdStatus',
        },
      ],
      results: [
        {
          id: 'R1',
          name: 'Bad Result',
          class: 'JHS 1',
          subject: 'Math',
          ca: 'NaN',
          exam: 'abc',
          total: 'NaN',
          grade: '',
        },
        {
          id: 'R2',
          name: 'Out of Bounds',
          class: 'JHS 2',
          subject: 'Science',
          ca: 999,
          exam: -50,
          total: 999,
          grade: 'Z',
        },
      ],
      payments: [
        {
          id: 'P1',
          name: 'Bad Pay',
          method: 'Cash',
          amount: 'GHS NaN',
          date: '2026',
          status: 'Successful',
        },
        {
          id: 'P2',
          name: 'Neg Pay',
          method: 'Card',
          amount: 'GHS -999',
          date: '2026',
          status: 'Successful',
        },
      ],
    });

    expect(db.students).toHaveLength(2);
    expect(db.students[0].attendance).toBe('0%');
    expect(db.students[1].attendance).toBe('100%');

    expect(db.fees[0]).toMatchObject({
      id: 'F1',
      amount: 'GHS 0',
      paid: 'GHS 0',
      balance: 'GHS 0',
      status: 'Overdue',
    });
    expect(db.fees[1]).toMatchObject({
      id: 'F2',
      amount: 'GHS 0',
      paid: 'GHS 0',
      balance: 'GHS 0',
      status: 'Overdue',
    });

    expect(db.results[0]).toMatchObject({
      id: 'R1',
      ca: 0,
      exam: 0,
      total: 0,
      grade: 'E',
    });
    expect(db.results[1]).toMatchObject({
      id: 'R2',
      ca: 0,
      exam: 0,
      total: 0,
      grade: 'E',
    });

    expect(db.payments[0].amount).toBe('GHS 0');
    expect(db.payments[1].amount).toBe('GHS 0');
    expect(JSON.stringify(db)).not.toContain('NaN');
  });

  it('sanitizes malformed nested reportSnapshots and settingsAudit entries', () => {
    const db = hydrateDb({
      reportSnapshots: [
        null,
        'bad',
        {
          id: 'SNAP-1',
          title: 12345,
          tab: 'finance',
          tabLabel: null,
          rowCount: 'NaN',
          filters: { search: 123, term: null, cls: {}, status: ['x'] },
          kpis: [null, {}, { label: 'Expected', value: 1250, note: undefined }],
        },
      ],
      settingsAudit: [
        null,
        {
          id: 'AUD-1',
          actor: null,
          role: 42,
          summary: null,
          changes: [null, 'bad', { field: 'School Name', from: null, to: undefined }],
        },
      ],
    });

    expect(db.reportSnapshots).toHaveLength(1);
    const snap = db.reportSnapshots[0];
    expect(snap.title).toBe('Saved Report Snapshot');
    expect(snap.filters.search).toBe('123');
    expect(snap.filters.term).toBe('All');
    expect(snap.filters.cls).toBe('All');
    expect(snap.filters.status).toBe('All');
    expect(snap.rowCount).toBe(0);
    expect(snap.kpis).toHaveLength(2);
    expect(snap.kpis[0]).toEqual({ label: 'Metric', value: '—', note: '' });
    expect(snap.kpis[1]).toEqual({ label: 'Expected', value: '1250', note: '' });

    expect(db.settingsAudit).toHaveLength(1);
    const audit = db.settingsAudit[0];
    expect(audit.actor).toBe('Headmaster');
    expect(audit.changes).toEqual([{ field: 'School Name', from: 'Empty', to: 'Empty' }]);
  });

  it('enforces caps on reportSnapshots (<= 40) and settingsAudit (<= 50)', () => {
    const manySnapshots = Array.from({ length: 65 }, (_, i) => ({
      id: `SNAP-${i}`,
      title: `Snap ${i}`,
      tab: 'executive',
    }));
    const manyAudits = Array.from({ length: 80 }, (_, i) => ({
      id: `AUD-${i}`,
      summary: `Change ${i}`,
      changes: [],
    }));

    const db = hydrateDb({ reportSnapshots: manySnapshots, settingsAudit: manyAudits });
    expect(db.reportSnapshots).toHaveLength(MAX_REPORT_SNAPSHOTS);
    expect(db.settingsAudit).toHaveLength(MAX_SETTINGS_AUDIT);
  });
});

describe('sanitizeSettings self-healing', () => {
  it('self-heals invalid weights, non-descending thresholds, low-contrast brandColor, and bad channels', () => {
    const healed = sanitizeSettings({
      profile: {
        schoolName: ' ',
        contactEmail: 'bad-email',
        brandColor: '#ffffff',
      },
      academic: {
        caWeight: 50,
        examWeight: 60,
        thresholds: { A: 60, B: 80, C: 70, D: 50 },
        termStartDate: '2026-10-01',
        termEndDate: '2026-09-01',
      },
      finance: {
        acceptedChannels: ['Crypto', 'Card', 'Mobile Money'],
        currencyCode: 'ZZZ',
        invoicePrefix: 'bad!',
      },
      controls: {
        rowsPerPageDefault: 999,
      },
    });

    expect(healed.profile.schoolName).toBe(DEFAULT_SETTINGS.profile.schoolName);
    expect(healed.profile.contactEmail).toBe(DEFAULT_SETTINGS.profile.contactEmail);
    expect(healed.profile.brandColor).toBe(DEFAULT_SETTINGS.profile.brandColor);

    expect(healed.academic.caWeight).toBe(DEFAULT_SETTINGS.academic.caWeight);
    expect(healed.academic.examWeight).toBe(DEFAULT_SETTINGS.academic.examWeight);
    expect(healed.academic.thresholds).toEqual(DEFAULT_SETTINGS.academic.thresholds);
    expect(healed.academic.termEndDate >= healed.academic.termStartDate).toBe(true);

    // Valid channels preserved in canonical order, invalid channel stripped
    expect(healed.finance.acceptedChannels).toEqual(['Mobile Money', 'Card']);
    expect(healed.finance.currencyCode).toBe(DEFAULT_SETTINGS.finance.currencyCode);
    expect(healed.finance.invoicePrefix).toBe(DEFAULT_SETTINGS.finance.invoicePrefix);
    expect(healed.controls.rowsPerPageDefault).toBe(DEFAULT_SETTINGS.controls.rowsPerPageDefault);

    // Empty acceptedChannels falls back to default channels
    const emptyCh = sanitizeSettings({ finance: { acceptedChannels: [] } });
    expect(emptyCh.finance.acceptedChannels).toEqual(DEFAULT_SETTINGS.finance.acceptedChannels);
  });
});
