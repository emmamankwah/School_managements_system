import { useDeferredValue, useEffect, useId, useMemo, useRef, useState } from 'react';
import { DEFAULT_SETTINGS, MAX_REPORT_SNAPSHOTS } from '../data';
import {
  useDeleteSnapshotMutation,
  useSaveSnapshotMutation,
  type StorageErrorHandler,
} from '../queries';
import {
  computeGrade,
  computeRate,
  exportCsv,
  formatCurrency,
  formatShortDateTime,
  generateId,
  parseCurrency,
  parsePercent,
  safeNumber,
  useOverlayBehavior,
} from '../utils';
import { Badge, EmptyState, Pagination } from './UiPrimitives';
import type {
  EduPulseDb,
  GradeLetter,
  PageSizeOption,
  ReportKpi,
  ReportSnapshot,
  ReportTabId,
  Role,
  SchoolSettings,
  ToastTone,
} from '../types';

interface TabMeta {
  id: ReportTabId;
  label: string;
}

const ALL_TABS: readonly TabMeta[] = [
  { id: 'executive', label: 'Executive Summary' },
  { id: 'academic', label: 'Academic' },
  { id: 'attendance', label: 'Attendance' },
  { id: 'finance', label: 'Finance & Fees' },
  { id: 'payments', label: 'Payments' },
];

const BURSAR_TABS: readonly ReportTabId[] = ['finance', 'payments'];

const STATUS_OPTIONS_BY_TAB: Record<ReportTabId, readonly string[]> = {
  executive: ['All', 'High (>=80%)', 'Moderate (50–79%)', 'Attention (<50%)'],
  academic: ['All', 'A', 'B', 'C', 'D', 'E'],
  attendance: ['All', 'Present', 'Late', 'Absent'],
  finance: ['All', 'Paid', 'Part-paid', 'Overdue'],
  payments: ['All', 'Successful', 'Pending', 'Failed'],
};

const DONUT_COLORS = ['#3177df', '#14855c', '#d97706', '#6366f1', '#be454a', '#0f766e'];
const GRADE_COLORS: Record<GradeLetter, string> = {
  A: '#14855c',
  B: '#3177df',
  C: '#d97706',
  D: '#ea580c',
  E: '#be454a',
};

interface ReportColumn {
  key: string;
  label: string;
  numeric?: boolean;
  badge?: boolean;
}

interface ReportRow extends Record<string, unknown> {
  _key: string;
  _sort?: Record<string, number>;
}

interface FinanceClassBar {
  label: string;
  expected: number;
  collected: number;
}

interface SubjectBar {
  label: string;
  rate: number;
  avg: number;
  count: number;
  passed?: number;
  scoreSum?: number;
}

interface AttendanceClassBar {
  label: string;
  total: number;
  present: number;
  late?: number;
  absent?: number;
  rate: number;
}

interface PaymentChannelBar {
  label: string;
  count: number;
  volume: number;
  share: number;
}

type ReportCharts =
  | {
      kind: 'finance';
      classBars: FinanceClassBar[];
      collectionRate: number;
      totalExpected: number;
      totalCollected: number;
      statusCounts: { Paid: number; 'Part-paid': number; Overdue: number };
    }
  | {
      kind: 'academic';
      gradeCounts: Record<GradeLetter, number>;
      subjectBars: SubjectBar[];
      totalRecords: number;
    }
  | {
      kind: 'attendance';
      split: {
        present: number;
        late: number;
        absent: number;
        total: number;
        presentRate: number;
        lateRate: number;
        absentRate: number;
      };
      classBars: AttendanceClassBar[];
    }
  | {
      kind: 'payments';
      channelBreakdown: PaymentChannelBar[];
      totalVolume: number;
      totalCount: number;
    };

interface ReportComputedData {
  columns: ReportColumn[];
  rows: ReportRow[];
  kpis: ReportKpi[];
  charts: ReportCharts;
}

function capGroupsWithOther<T>(
  items: T[],
  maxGroups: number,
  combineOther: (rest: T[]) => T,
): T[] {
  if (items.length <= maxGroups) return items;
  const top = items.slice(0, maxGroups);
  const rest = items.slice(maxGroups);
  return [...top, combineOther(rest)];
}

interface PrintPreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  settings?: SchoolSettings;
  role: string;
  filterSummary: string;
  kpis: readonly ReportKpi[];
  columns: readonly ReportColumn[];
  rows: readonly ReportRow[];
  generatedAt: string;
  isSnapshot?: boolean;
}

function PrintPreviewModal({
  isOpen,
  onClose,
  title,
  subtitle,
  settings,
  role,
  filterSummary,
  kpis,
  columns,
  rows,
  generatedAt,
  isSnapshot = false,
}: PrintPreviewModalProps) {
  const titleId = useId();
  useOverlayBehavior(isOpen, onClose);

  if (!isOpen) return null;

  const profile = settings?.profile || DEFAULT_SETTINGS.profile;
  const academic = settings?.academic || DEFAULT_SETTINGS.academic;
  const maxPrintRows = 200;
  const previewRows = Array.isArray(rows) ? rows.slice(0, maxPrintRows) : [];
  const totalCount = Array.isArray(rows) ? rows.length : 0;

  return (
    <div
      className="modal-backdrop print-modal-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="modal modal-wide print-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <div className="modal-head no-print">
          <h2 id={titleId}>{isSnapshot ? 'Saved Snapshot Preview' : 'Print Report Preview'}</h2>
          <button
            type="button"
            className="modal-close-btn"
            onClick={onClose}
            aria-label="Close preview"
          >
            ×
          </button>
        </div>

        <div className="modal-body print-sheet">
          <div className="print-school-head">
            <div className="print-school-brand">
              <div className="print-crest" aria-hidden="true">
                {(profile.schoolName || 'A')[0].toUpperCase()}
              </div>
              <div>
                <h2>{profile.schoolName || DEFAULT_SETTINGS.profile.schoolName}</h2>
                <p className="print-meta">
                  {profile.location || DEFAULT_SETTINGS.profile.location}
                  {profile.motto ? ` · “${profile.motto}”` : ''}
                </p>
                <p className="print-meta">
                  {profile.contactEmail} · {profile.contactPhone}
                </p>
              </div>
            </div>
            <div className="print-doc-meta">
              <span className="badge blue">
                {academic.academicYear || '2026/27'} · {academic.currentTerm || 'Term 1'}
              </span>
              <div>
                <strong>{title}</strong>
              </div>
              <small>Generated: {generatedAt}</small>
              <small>Prepared by: {role}</small>
            </div>
          </div>

          {subtitle && <p className="print-subtitle">{subtitle}</p>}
          <div className="print-filter-bar">
            <strong>Active filters:</strong> {filterSummary}
          </div>

          <div className="print-kpis">
            {kpis.map((kpi) => (
              <div className="print-kpi" key={kpi.label}>
                <span>{kpi.label}</span>
                <strong>{kpi.value}</strong>
                {kpi.note && <small>{kpi.note}</small>}
              </div>
            ))}
          </div>

          {!isSnapshot && columns.length > 0 && (
            <>
              {totalCount > maxPrintRows && (
                <div className="notice print-cap-notice">
                  Showing first {maxPrintRows} of {totalCount.toLocaleString()} filtered rows for
                  print preview. Use <strong>Export CSV</strong> to download the complete dataset.
                </div>
              )}
              <div className="table-wrap print-table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      {columns.map((col) => (
                        <th key={col.key}>{col.label}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {previewRows.length > 0 ? (
                      previewRows.map((row, idx) => (
                        <tr key={row._key || idx}>
                          {columns.map((col) => (
                            <td key={col.key}>
                              {col.badge ? (
                                <Badge value={row[col.key]} />
                              ) : (
                                String(row[col.key] ?? '—')
                              )}
                            </td>
                          ))}
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={columns.length}>
                          <div className="empty">No matching records for these filters.</div>
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </>
          )}

          <div className="print-signatures">
            <div className="print-sig-box">
              <div className="print-sig-line" />
              <strong>{profile.headmasterName || DEFAULT_SETTINGS.profile.headmasterName}</strong>
              <span>Headmaster</span>
            </div>
            <div className="print-sig-box">
              <div className="print-sig-line" />
              <strong>{profile.bursarName || DEFAULT_SETTINGS.profile.bursarName}</strong>
              <span>School Bursar</span>
            </div>
            <div className="print-sig-box">
              <div className="print-sig-line" />
              <strong>Date & Official Stamp</strong>
              <span>{new Date().toLocaleDateString('en-GB')}</span>
            </div>
          </div>
        </div>

        <div className="modal-foot no-print">
          <button type="button" className="btn" onClick={onClose}>
            Close
          </button>
          <button type="button" className="btn primary" onClick={() => window.print()}>
            Print Report
          </button>
        </div>
      </div>
    </div>
  );
}

export interface ReportsPageProps {
  role: Role;
  db: EduPulseDb;
  settings?: SchoolSettings;
  showToast?: (message: string, tone?: ToastTone) => void;
  onStorageError?: StorageErrorHandler;
  onBackToOverview: () => void;
}

export default function ReportsPage({
  role,
  db,
  settings,
  showToast,
  onStorageError,
  onBackToOverview,
}: ReportsPageProps) {
  const { saveSnapshot } = useSaveSnapshotMutation(onStorageError);
  const { deleteSnapshot } = useDeleteSnapshotMutation(onStorageError);

  const allowedTabs = useMemo(() => {
    if (role === 'Headmaster') return ALL_TABS;
    if (role === 'Bursar') return ALL_TABS.filter((t) => BURSAR_TABS.includes(t.id));
    return [];
  }, [role]);

  const defaultPageSize: PageSizeOption = settings?.controls?.rowsPerPageDefault || 25;
  const [activeTab, setActiveTab] = useState<ReportTabId>(() =>
    role === 'Bursar' ? 'finance' : 'executive',
  );
  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);
  const [termFilter, setTermFilter] = useState('All');
  const [classFilter, setClassFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [sortConfig, setSortConfig] = useState<{ key: string; direction: 'asc' | 'desc' }>({
    key: '',
    direction: 'asc',
  });
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<PageSizeOption>(defaultPageSize);
  const [printOpen, setPrintOpen] = useState(false);
  const [printGeneratedAt, setPrintGeneratedAt] = useState('');
  const [snapshotPreview, setSnapshotPreview] = useState<ReportSnapshot | null>(null);
  const [exportLocked, setExportLocked] = useState(false);
  const exportTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const isModalPrint = Boolean(printOpen || snapshotPreview);
    if (typeof document !== 'undefined' && document.body) {
      document.body.classList.toggle('printing-modal', isModalPrint);
    }
    return () => {
      if (typeof document !== 'undefined' && document.body) {
        document.body.classList.remove('printing-modal');
      }
    };
  }, [printOpen, snapshotPreview]);

  useEffect(() => {
    if (allowedTabs.length === 0) return;
    if (!allowedTabs.some((t) => t.id === activeTab)) {
      setActiveTab(allowedTabs[0].id);
      setStatusFilter('All');
      setSortConfig({ key: '', direction: 'asc' });
      setPage(1);
    }
  }, [allowedTabs, activeTab]);

  useEffect(() => {
    setPageSize(defaultPageSize);
    setPage(1);
  }, [defaultPageSize]);

  useEffect(() => {
    setPage(1);
  }, [activeTab, deferredSearch, termFilter, classFilter, statusFilter]);

  useEffect(() => {
    return () => {
      if (exportTimerRef.current !== null) window.clearTimeout(exportTimerRef.current);
    };
  }, []);

  const profile = settings?.profile || DEFAULT_SETTINGS.profile;
  const academic = settings?.academic || DEFAULT_SETTINGS.academic;
  const finance = settings?.finance || DEFAULT_SETTINGS.finance;
  const controls = settings?.controls || DEFAULT_SETTINGS.controls;
  const currencyCode = finance.currencyCode || 'GHS';
  const csvEnabled = controls.enableCsvExport !== false;
  const legacyDefaultTerm = academic?.terms?.[0] || 'Term 1';

  const studentClassMap = useMemo(() => {
    const map = new Map<string, string>();
    const students = Array.isArray(db?.students) ? db.students : [];
    for (const s of students) {
      const name = String(s?.name || '').trim().toLowerCase();
      const cls = String(s?.class || '').trim();
      if (name && cls && !map.has(name)) {
        map.set(name, cls);
      }
    }
    const fees = Array.isArray(db?.fees) ? db.fees : [];
    for (const f of fees) {
      const name = String(f?.name || '').trim().toLowerCase();
      const cls = String(f?.class || '').trim();
      if (name && cls && !map.has(name)) {
        map.set(name, cls);
      }
    }
    return map;
  }, [db?.students, db?.fees]);

  const termOptions = useMemo(() => {
    const set = new Set<string>(
      Array.isArray(academic.terms) ? academic.terms : ['Term 1', 'Term 2', 'Term 3'],
    );
    const sources: Array<ReadonlyArray<{ term?: string }> | undefined> = [
      db?.fees,
      db?.attendance,
      db?.results,
      db?.payments,
    ];
    for (const list of sources) {
      if (!Array.isArray(list)) continue;
      for (const item of list) {
        const t = String(item?.term || '').trim();
        if (t) set.add(t);
      }
    }
    return ['All', ...Array.from(set)];
  }, [academic.terms, db?.fees, db?.attendance, db?.results, db?.payments]);

  const classOptions = useMemo(() => {
    const set = new Set<string>();
    const sources: Array<ReadonlyArray<{ class?: string }> | undefined> = [
      db?.students,
      db?.results,
      db?.attendance,
      db?.fees,
    ];
    for (const list of sources) {
      if (!Array.isArray(list)) continue;
      for (const item of list) {
        const cls = String(item?.class || '').trim();
        if (cls) set.add(cls);
      }
    }
    return ['All', ...Array.from(set).sort((a, b) => a.localeCompare(b))];
  }, [db?.students, db?.results, db?.attendance, db?.fees]);

  const statusOptions = STATUS_OPTIONS_BY_TAB[activeTab] || ['All'];

  useEffect(() => {
    if (!termOptions.includes(termFilter)) setTermFilter('All');
  }, [termOptions, termFilter]);

  useEffect(() => {
    if (!classOptions.includes(classFilter)) setClassFilter('All');
  }, [classOptions, classFilter]);

  useEffect(() => {
    if (!statusOptions.includes(statusFilter)) setStatusFilter('All');
  }, [statusOptions, statusFilter]);

  const reportData = useMemo<ReportComputedData>(() => {
    const students = Array.isArray(db?.students) ? db.students : [];
    const attendance = Array.isArray(db?.attendance) ? db.attendance : [];
    const results = Array.isArray(db?.results) ? db.results : [];
    const fees = Array.isArray(db?.fees) ? db.fees : [];
    const payments = Array.isArray(db?.payments) ? db.payments : [];
    const q = deferredSearch.trim().toLowerCase();
    const passThreshold = safeNumber(academic?.thresholds?.D, 50);

    const matchesSearch = (values: unknown[]) => {
      if (!q) return true;
      return values.some((v) => String(v ?? '').toLowerCase().includes(q));
    };

    if (activeTab === 'academic') {
      const rows: ReportRow[] = [];
      let scoreSum = 0;
      let passCount = 0;
      let gradeACount = 0;
      const gradeCounts: Record<GradeLetter, number> = { A: 0, B: 0, C: 0, D: 0, E: 0 };
      const subjectMap = new Map<
        string,
        { subject: string; total: number; passed: number; scoreSum: number }
      >();

      for (let i = 0; i < results.length; i += 1) {
        const r = results[i];
        const cls = String(r?.class || 'Unassigned').trim() || 'Unassigned';
        const ca = safeNumber(r?.ca, 0);
        const exam = safeNumber(r?.exam, 0);
        const total = safeNumber(r?.total, Math.round((ca + exam) * 10) / 10);
        const grade = String(r?.grade || computeGrade(total, academic?.thresholds)).toUpperCase();
        const subject = String(r?.subject || 'General').trim() || 'General';
        const rowTerm = String(r?.term || legacyDefaultTerm).trim();

        if (termFilter !== 'All' && rowTerm !== termFilter) continue;
        if (classFilter !== 'All' && cls !== classFilter) continue;
        if (statusFilter !== 'All' && grade !== statusFilter) continue;
        if (!matchesSearch([r?.id, r?.name, cls, subject, grade, total])) continue;

        scoreSum += total;
        const passed = total >= passThreshold;
        if (passed) passCount += 1;
        if (grade === 'A') gradeACount += 1;
        if (grade in gradeCounts) gradeCounts[grade as GradeLetter] += 1;

        const sub = subjectMap.get(subject) || { subject, total: 0, passed: 0, scoreSum: 0 };
        sub.total += 1;
        if (passed) sub.passed += 1;
        sub.scoreSum += total;
        subjectMap.set(subject, sub);

        rows.push({
          _key: `res-${r?.id || i}-${i}`,
          id: String(r?.id || '—'),
          name: String(r?.name || '—'),
          class: cls,
          subject,
          ca,
          exam,
          total,
          grade,
          _sort: { ca, exam, total },
        });
      }

      const avgScore = rows.length ? Math.round((scoreSum / rows.length) * 10) / 10 : 0;
      const passRate = computeRate(passCount, rows.length);
      const distRate = computeRate(gradeACount, rows.length);

      const subjectBars = capGroupsWithOther<SubjectBar>(
        Array.from(subjectMap.values())
          .map((s) => ({
            label: s.subject,
            rate: computeRate(s.passed, s.total),
            avg: s.total ? Math.round((s.scoreSum / s.total) * 10) / 10 : 0,
            count: s.total,
            passed: s.passed,
            scoreSum: s.scoreSum,
          }))
          .sort((a, b) => b.count - a.count || b.rate - a.rate),
        8,
        (rest) => {
          const total = rest.reduce((acc, x) => acc + x.count, 0);
          const passed = rest.reduce((acc, x) => acc + (x.passed || 0), 0);
          const sum = rest.reduce((acc, x) => acc + (x.scoreSum || 0), 0);
          return {
            label: `Other (${rest.length})`,
            rate: computeRate(passed, total),
            avg: total ? Math.round((sum / total) * 10) / 10 : 0,
            count: total,
          };
        },
      );

      return {
        columns: [
          { key: 'id', label: 'ID' },
          { key: 'name', label: 'Student' },
          { key: 'class', label: 'Class' },
          { key: 'subject', label: 'Subject' },
          { key: 'ca', label: `CA / ${academic.caWeight}`, numeric: true },
          { key: 'exam', label: `Exam / ${academic.examWeight}`, numeric: true },
          { key: 'total', label: 'Total', numeric: true },
          { key: 'grade', label: 'Grade', badge: true },
        ],
        rows,
        kpis: [
          { label: 'Assessments', value: rows.length.toLocaleString(), note: 'Filtered results' },
          {
            label: 'Average score',
            value: `${avgScore}%`,
            note: `CA ${academic.caWeight} / Exam ${academic.examWeight}`,
          },
          { label: 'Pass rate', value: `${passRate}%`, note: `Score >= ${passThreshold}%` },
          {
            label: 'Grade A distinctions',
            value: `${gradeACount} (${distRate}%)`,
            note: `Score >= ${academic.thresholds?.A ?? 80}%`,
          },
        ],
        charts: { kind: 'academic', gradeCounts, subjectBars, totalRecords: rows.length },
      };
    }

    if (activeTab === 'attendance') {
      const rows: ReportRow[] = [];
      let present = 0;
      let late = 0;
      let absent = 0;
      const classMap = new Map<
        string,
        { label: string; total: number; present: number; late: number; absent: number }
      >();

      for (let i = 0; i < attendance.length; i += 1) {
        const a = attendance[i];
        const cls = String(a?.class || 'Unassigned').trim() || 'Unassigned';
        const status = String(a?.status || 'Present').trim();
        const rowTerm = String(a?.term || legacyDefaultTerm).trim();

        if (termFilter !== 'All' && rowTerm !== termFilter) continue;
        if (classFilter !== 'All' && cls !== classFilter) continue;
        if (statusFilter !== 'All' && status.toLowerCase() !== statusFilter.toLowerCase()) continue;
        if (!matchesSearch([a?.id, a?.name, cls, a?.date, status])) continue;

        const isPresent = /^present$/i.test(status);
        const isLate = /^late$/i.test(status);
        const isAbsent = /^absent$/i.test(status);
        if (isPresent) present += 1;
        else if (isLate) late += 1;
        else if (isAbsent) absent += 1;

        const bucket = classMap.get(cls) || { label: cls, total: 0, present: 0, late: 0, absent: 0 };
        bucket.total += 1;
        if (isPresent) bucket.present += 1;
        else if (isLate) bucket.late += 1;
        else if (isAbsent) bucket.absent += 1;
        classMap.set(cls, bucket);

        rows.push({
          _key: `att-${a?.id || i}-${i}`,
          id: String(a?.id || '—'),
          name: String(a?.name || '—'),
          class: cls,
          date: String(a?.date || '—'),
          status,
        });
      }

      const presentRate = computeRate(present, rows.length);
      const lateRate = computeRate(late, rows.length);
      const absentRate = computeRate(absent, rows.length);

      const classBars = capGroupsWithOther<AttendanceClassBar>(
        Array.from(classMap.values())
          .map((c) => ({
            ...c,
            rate: computeRate(c.present, c.total),
          }))
          .sort((a, b) => b.total - a.total || b.rate - a.rate),
        8,
        (rest) => {
          const total = rest.reduce((acc, x) => acc + x.total, 0);
          const p = rest.reduce((acc, x) => acc + x.present, 0);
          return {
            label: `Other (${rest.length})`,
            total,
            present: p,
            rate: computeRate(p, total),
          };
        },
      );

      return {
        columns: [
          { key: 'id', label: 'ID' },
          { key: 'name', label: 'Student' },
          { key: 'class', label: 'Class' },
          { key: 'date', label: 'Date' },
          { key: 'status', label: 'Status', badge: true },
        ],
        rows,
        kpis: [
          {
            label: 'Attendance entries',
            value: rows.length.toLocaleString(),
            note: 'Filtered sessions',
          },
          { label: 'Present rate', value: `${presentRate}%`, note: `${present} marked present` },
          { label: 'Late rate', value: `${lateRate}%`, note: `${late} marked late` },
          { label: 'Absent count', value: `${absent}`, note: `${absentRate}% of records` },
        ],
        charts: {
          kind: 'attendance',
          split: { present, late, absent, total: rows.length, presentRate, lateRate, absentRate },
          classBars,
        },
      };
    }

    if (activeTab === 'finance') {
      const rows: ReportRow[] = [];
      let totalExpected = 0;
      let totalCollected = 0;
      let totalBalance = 0;
      const statusCounts = { Paid: 0, 'Part-paid': 0, Overdue: 0 };
      const classFinance = new Map<string, FinanceClassBar>();

      for (let i = 0; i < fees.length; i += 1) {
        const f = fees[i];
        const cls = String(f?.class || 'Unassigned').trim() || 'Unassigned';
        const term = String(f?.term || legacyDefaultTerm).trim();
        const status = String(f?.status || 'Part-paid').trim();

        if (termFilter !== 'All' && term !== termFilter) continue;
        if (classFilter !== 'All' && cls !== classFilter) continue;
        if (statusFilter !== 'All' && status.toLowerCase() !== statusFilter.toLowerCase()) continue;
        if (!matchesSearch([f?.id, f?.name, cls, term, f?.amount, f?.paid, f?.balance, status])) {
          continue;
        }

        const expectedVal = parseCurrency(f?.amount);
        const paidVal = parseCurrency(f?.paid);
        const balanceVal =
          f?.balance !== undefined && f?.balance !== ''
            ? parseCurrency(f?.balance)
            : Math.max(0, expectedVal - paidVal);

        totalExpected += expectedVal;
        totalCollected += paidVal;
        totalBalance += balanceVal;

        if (/^paid$/i.test(status)) statusCounts.Paid += 1;
        else if (/^part-paid$/i.test(status)) statusCounts['Part-paid'] += 1;
        else statusCounts.Overdue += 1;

        const bucket = classFinance.get(cls) || { label: cls, expected: 0, collected: 0 };
        bucket.expected += expectedVal;
        bucket.collected += paidVal;
        classFinance.set(cls, bucket);

        rows.push({
          _key: `fee-${f?.id || i}-${i}`,
          id: String(f?.id || '—'),
          name: String(f?.name || '—'),
          class: cls,
          term,
          amount: formatCurrency(expectedVal, currencyCode),
          paid: formatCurrency(paidVal, currencyCode),
          balance: formatCurrency(balanceVal, currencyCode),
          status,
          _sort: { amount: expectedVal, paid: paidVal, balance: balanceVal },
        });
      }

      const collectionRate = computeRate(totalCollected, totalExpected);
      const classBars = capGroupsWithOther<FinanceClassBar>(
        Array.from(classFinance.values()).sort((a, b) => b.expected - a.expected),
        8,
        (rest) => ({
          label: `Other (${rest.length})`,
          expected: rest.reduce((acc, x) => acc + x.expected, 0),
          collected: rest.reduce((acc, x) => acc + x.collected, 0),
        }),
      );

      return {
        columns: [
          { key: 'id', label: 'Invoice' },
          { key: 'name', label: 'Student' },
          { key: 'class', label: 'Class' },
          { key: 'term', label: 'Term' },
          { key: 'amount', label: 'Expected', numeric: true },
          { key: 'paid', label: 'Collected', numeric: true },
          { key: 'balance', label: 'Balance', numeric: true },
          { key: 'status', label: 'Status', badge: true },
        ],
        rows,
        kpis: [
          {
            label: 'Expected fees',
            value: formatCurrency(totalExpected, currencyCode),
            note: `${rows.length} invoices`,
          },
          {
            label: 'Fees collected',
            value: formatCurrency(totalCollected, currencyCode),
            note: `${statusCounts.Paid} fully paid`,
          },
          {
            label: 'Outstanding balance',
            value: formatCurrency(totalBalance, currencyCode),
            note: `${statusCounts.Overdue} overdue`,
          },
          {
            label: 'Collection rate',
            value: `${collectionRate}%`,
            note: `${statusCounts['Part-paid']} part-paid`,
          },
        ],
        charts: {
          kind: 'finance',
          classBars,
          collectionRate,
          totalExpected,
          totalCollected,
          statusCounts,
        },
      };
    }

    if (activeTab === 'payments') {
      const rows: ReportRow[] = [];
      let totalVolume = 0;
      let successfulVol = 0;
      let successfulCount = 0;
      let pendingVol = 0;
      let pendingCount = 0;
      const channelMap = new Map<string, { label: string; count: number; volume: number }>();

      for (let i = 0; i < payments.length; i += 1) {
        const p = payments[i];
        const nameKey = String(p?.name || '').trim().toLowerCase();
        const explicitClass = String(p?.class || '').trim();
        const joinedClass = explicitClass || studentClassMap.get(nameKey) || 'Unassigned';
        const method = String(p?.method || 'Other').trim() || 'Other';
        const status = String(p?.status || 'Successful').trim();
        const rowTerm = String(p?.term || legacyDefaultTerm).trim();

        if (termFilter !== 'All' && rowTerm !== termFilter) continue;
        if (classFilter !== 'All' && joinedClass !== classFilter) continue;
        if (statusFilter !== 'All' && status.toLowerCase() !== statusFilter.toLowerCase()) continue;
        if (!matchesSearch([p?.id, p?.name, joinedClass, method, p?.amount, p?.date, status])) {
          continue;
        }

        const amountVal = parseCurrency(p?.amount);
        totalVolume += amountVal;
        if (/^successful$/i.test(status)) {
          successfulVol += amountVal;
          successfulCount += 1;
        } else if (/^pending$/i.test(status)) {
          pendingVol += amountVal;
          pendingCount += 1;
        }

        const ch = channelMap.get(method) || { label: method, count: 0, volume: 0 };
        ch.count += 1;
        ch.volume += amountVal;
        channelMap.set(method, ch);

        rows.push({
          _key: `pay-${p?.id || i}-${i}`,
          id: String(p?.id || '—'),
          name: String(p?.name || '—'),
          class: joinedClass,
          method,
          amount: formatCurrency(amountVal, currencyCode),
          date: String(p?.date || '—'),
          status,
          _sort: { amount: amountVal },
        });
      }

      const channelBreakdown = capGroupsWithOther<PaymentChannelBar>(
        Array.from(channelMap.values())
          .map((c) => ({
            ...c,
            share: computeRate(c.volume, totalVolume),
          }))
          .sort((a, b) => b.volume - a.volume),
        6,
        (rest) => {
          const volume = rest.reduce((acc, x) => acc + x.volume, 0);
          return {
            label: `Other (${rest.length})`,
            count: rest.reduce((acc, x) => acc + x.count, 0),
            volume,
            share: computeRate(volume, totalVolume),
          };
        },
      );

      const topChannel = channelBreakdown[0]?.label || '—';

      return {
        columns: [
          { key: 'id', label: 'Receipt' },
          { key: 'name', label: 'Student' },
          { key: 'class', label: 'Class' },
          { key: 'method', label: 'Channel' },
          { key: 'amount', label: 'Amount', numeric: true },
          { key: 'date', label: 'Date' },
          { key: 'status', label: 'Status', badge: true },
        ],
        rows,
        kpis: [
          {
            label: 'Transactions',
            value: rows.length.toLocaleString(),
            note: `${successfulCount} successful`,
          },
          {
            label: 'Cleared volume',
            value: formatCurrency(successfulVol, currencyCode),
            note: 'Reconciled receipts',
          },
          {
            label: 'Pending volume',
            value: formatCurrency(pendingVol, currencyCode),
            note: `${pendingCount} awaiting clearance`,
          },
          {
            label: 'Top channel',
            value: topChannel,
            note: channelBreakdown[0] ? `${channelBreakdown[0].share}% share` : 'No volume',
          },
        ],
        charts: {
          kind: 'payments',
          channelBreakdown,
          totalVolume,
          totalCount: rows.length,
        },
      };
    }

    // Executive Summary
    interface ExecBucket {
      class: string;
      students: number;
      attPresent: number;
      attTotal: number;
      studentAttSum: number;
      scoreSum: number;
      scoreCount: number;
      passCount: number;
      expected: number;
      collected: number;
      balance: number;
      paidInvoices: number;
      partPaidInvoices: number;
      overdueInvoices: number;
    }

    const classRollup = new Map<string, ExecBucket>();
    const ensureBucket = (cls: string): ExecBucket => {
      const key = String(cls || 'Unassigned').trim() || 'Unassigned';
      const existing = classRollup.get(key);
      if (existing) return existing;
      const fresh: ExecBucket = {
        class: key,
        students: 0,
        attPresent: 0,
        attTotal: 0,
        studentAttSum: 0,
        scoreSum: 0,
        scoreCount: 0,
        passCount: 0,
        expected: 0,
        collected: 0,
        balance: 0,
        paidInvoices: 0,
        partPaidInvoices: 0,
        overdueInvoices: 0,
      };
      classRollup.set(key, fresh);
      return fresh;
    };

    for (const s of students) {
      const cls = String(s?.class || 'Unassigned').trim() || 'Unassigned';
      if (classFilter !== 'All' && cls !== classFilter) continue;
      const b = ensureBucket(cls);
      b.students += 1;
      b.studentAttSum += parsePercent(s?.attendance);
    }

    for (const a of attendance) {
      const cls = String(a?.class || 'Unassigned').trim() || 'Unassigned';
      const rowTerm = String(a?.term || legacyDefaultTerm).trim();
      if (termFilter !== 'All' && rowTerm !== termFilter) continue;
      if (classFilter !== 'All' && cls !== classFilter) continue;
      const b = ensureBucket(cls);
      b.attTotal += 1;
      if (/^present$/i.test(String(a?.status || ''))) b.attPresent += 1;
    }

    for (const r of results) {
      const cls = String(r?.class || 'Unassigned').trim() || 'Unassigned';
      const rowTerm = String(r?.term || legacyDefaultTerm).trim();
      if (termFilter !== 'All' && rowTerm !== termFilter) continue;
      if (classFilter !== 'All' && cls !== classFilter) continue;
      const b = ensureBucket(cls);
      const total = safeNumber(r?.total, safeNumber(r?.ca, 0) + safeNumber(r?.exam, 0));
      b.scoreSum += total;
      b.scoreCount += 1;
      if (total >= passThreshold) b.passCount += 1;
    }

    for (const f of fees) {
      const cls = String(f?.class || 'Unassigned').trim() || 'Unassigned';
      const term = String(f?.term || legacyDefaultTerm).trim();
      if (termFilter !== 'All' && term !== termFilter) continue;
      if (classFilter !== 'All' && cls !== classFilter) continue;
      const b = ensureBucket(cls);
      const exp = parseCurrency(f?.amount);
      const paid = parseCurrency(f?.paid);
      const bal =
        f?.balance !== undefined && f?.balance !== ''
          ? parseCurrency(f?.balance)
          : Math.max(0, exp - paid);
      b.expected += exp;
      b.collected += paid;
      b.balance += bal;
      const st = String(f?.status || '');
      if (/^paid$/i.test(st)) b.paidInvoices += 1;
      else if (/^part-paid$/i.test(st)) b.partPaidInvoices += 1;
      else b.overdueInvoices += 1;
    }

    const rows: ReportRow[] = [];
    let sumStudents = 0;
    let sumStudentAtt = 0;
    let sumAttPresent = 0;
    let sumAttTotal = 0;
    let sumPass = 0;
    let sumScoresCount = 0;
    let sumExpected = 0;
    let sumCollected = 0;
    const filteredStatusCounts = { Paid: 0, 'Part-paid': 0, Overdue: 0 };

    for (const b of classRollup.values()) {
      const attRate =
        b.attTotal > 0
          ? computeRate(b.attPresent, b.attTotal)
          : b.students > 0
            ? Math.round((b.studentAttSum / b.students) * 10) / 10
            : 0;
      const avgScore = b.scoreCount > 0 ? Math.round((b.scoreSum / b.scoreCount) * 10) / 10 : 0;
      const collectionRate = computeRate(b.collected, b.expected);
      const health =
        collectionRate >= 80
          ? 'High (>=80%)'
          : collectionRate >= 50
            ? 'Moderate (50–79%)'
            : 'Attention (<50%)';

      if (statusFilter !== 'All' && health !== statusFilter) continue;
      if (!matchesSearch([b.class, b.students, attRate, avgScore, collectionRate, health])) continue;

      sumStudents += b.students;
      sumStudentAtt += b.studentAttSum;
      sumAttPresent += b.attPresent;
      sumAttTotal += b.attTotal;
      sumPass += b.passCount;
      sumScoresCount += b.scoreCount;
      sumExpected += b.expected;
      sumCollected += b.collected;
      filteredStatusCounts.Paid += b.paidInvoices;
      filteredStatusCounts['Part-paid'] += b.partPaidInvoices;
      filteredStatusCounts.Overdue += b.overdueInvoices;

      rows.push({
        _key: `exec-${b.class}`,
        class: b.class,
        students: b.students,
        attendanceRate: `${attRate}%`,
        avgScore: `${avgScore}%`,
        expected: formatCurrency(b.expected, currencyCode),
        collected: formatCurrency(b.collected, currencyCode),
        balance: formatCurrency(b.balance, currencyCode),
        collectionRate: `${collectionRate}%`,
        _sort: {
          students: b.students,
          attendanceRate: attRate,
          avgScore,
          expected: b.expected,
          collected: b.collected,
          balance: b.balance,
          collectionRate,
        },
      });
    }

    const overallAttRate =
      sumAttTotal > 0
        ? computeRate(sumAttPresent, sumAttTotal)
        : sumStudents > 0
          ? Math.round((sumStudentAtt / sumStudents) * 10) / 10
          : 0;
    const overallAttNote =
      sumAttTotal > 0 ? `${sumAttPresent}/${sumAttTotal} present` : 'Student profile avg';
    const overallPassRate = computeRate(sumPass, sumScoresCount);
    const overallCollectionRate = computeRate(sumCollected, sumExpected);

    const classBars = capGroupsWithOther<FinanceClassBar>(
      rows
        .map((r) => ({
          label: String(r.class),
          expected: r._sort?.expected ?? 0,
          collected: r._sort?.collected ?? 0,
        }))
        .sort((a, b) => b.expected - a.expected),
      8,
      (rest) => ({
        label: `Other (${rest.length})`,
        expected: rest.reduce((acc, x) => acc + x.expected, 0),
        collected: rest.reduce((acc, x) => acc + x.collected, 0),
      }),
    );

    return {
      columns: [
        { key: 'class', label: 'Class' },
        { key: 'students', label: 'Students', numeric: true },
        { key: 'attendanceRate', label: 'Attendance', numeric: true },
        { key: 'avgScore', label: 'Avg Score', numeric: true },
        { key: 'expected', label: 'Expected Fees', numeric: true },
        { key: 'collected', label: 'Collected', numeric: true },
        { key: 'balance', label: 'Outstanding', numeric: true },
        { key: 'collectionRate', label: 'Collection %', numeric: true },
      ],
      rows,
      kpis: [
        {
          label: 'Active students',
          value: sumStudents.toLocaleString(),
          note: `Across ${rows.length} classes`,
        },
        {
          label: 'Attendance rate',
          value: `${overallAttRate}%`,
          note: overallAttNote,
        },
        {
          label: 'Academic pass rate',
          value: `${overallPassRate}%`,
          note: `${sumPass}/${sumScoresCount} passed`,
        },
        {
          label: 'Fee collection',
          value: `${overallCollectionRate}%`,
          note: formatCurrency(sumCollected, currencyCode),
        },
      ],
      charts: {
        kind: 'finance',
        classBars,
        collectionRate: overallCollectionRate,
        totalExpected: sumExpected,
        totalCollected: sumCollected,
        statusCounts: filteredStatusCounts,
      },
    };
  }, [
    activeTab,
    db?.students,
    db?.attendance,
    db?.results,
    db?.fees,
    db?.payments,
    deferredSearch,
    termFilter,
    classFilter,
    statusFilter,
    academic,
    legacyDefaultTerm,
    currencyCode,
    studentClassMap,
  ]);

  const sortedRows = useMemo(() => {
    const list = [...reportData.rows];
    if (!sortConfig.key) return list;
    const { key, direction } = sortConfig;
    const mult = direction === 'asc' ? 1 : -1;

    list.sort((a, b) => {
      const aNum = a._sort && a._sort[key] !== undefined ? a._sort[key] : null;
      const bNum = b._sort && b._sort[key] !== undefined ? b._sort[key] : null;
      if (aNum !== null && bNum !== null) {
        return (aNum - bNum) * mult;
      }
      const aStr = String(a[key] ?? '');
      const bStr = String(b[key] ?? '');
      return aStr.localeCompare(bStr, undefined, { numeric: true, sensitivity: 'base' }) * mult;
    });
    return list;
  }, [reportData.rows, sortConfig]);

  const totalPages = Math.max(1, Math.ceil(sortedRows.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedRows = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return sortedRows.slice(start, start + pageSize);
  }, [sortedRows, safePage, pageSize]);

  const snapshots = useMemo(() => {
    const all = Array.isArray(db?.reportSnapshots) ? db.reportSnapshots : [];
    if (role === 'Bursar') {
      return all.filter((s) => BURSAR_TABS.includes(s?.tab as ReportTabId));
    }
    return all;
  }, [db?.reportSnapshots, role]);

  if (allowedTabs.length === 0) {
    return (
      <section className="card access-denied-card">
        <div className="eyebrow">Role-based access control</div>
        <h2>Reports workspace is restricted</h2>
        <p className="muted-copy">
          The Reports module is available to the <strong>Headmaster</strong> (school-wide analytics)
          and the <strong>Bursar</strong> (financial reports). Your current role ({role}) does not
          have permission to view institutional reports.
        </p>
        <div className="head-actions">
          <button type="button" className="btn primary" onClick={onBackToOverview}>
            ← Back to Overview
          </button>
        </div>
      </section>
    );
  }

  const hasActiveFilters =
    Boolean(search.trim()) ||
    termFilter !== 'All' ||
    classFilter !== 'All' ||
    statusFilter !== 'All';

  const filterSummary = [
    `Term: ${termFilter}`,
    `Class: ${classFilter}`,
    `Status: ${statusFilter}`,
    search.trim() ? `Search: “${search.trim()}”` : null,
  ]
    .filter(Boolean)
    .join(' · ');

  const currentTabMeta = allowedTabs.find((t) => t.id === activeTab) || allowedTabs[0];

  const handleSort = (colKey: string) => {
    setSortConfig((prev) => {
      if (prev.key === colKey) {
        return { key: colKey, direction: prev.direction === 'asc' ? 'desc' : 'asc' };
      }
      return { key: colKey, direction: 'asc' };
    });
  };

  const clearFilters = () => {
    setSearch('');
    setTermFilter('All');
    setClassFilter('All');
    setStatusFilter('All');
    setPage(1);
  };

  const openPrintPreview = () => {
    setPrintGeneratedAt(formatShortDateTime(new Date().toISOString()));
    setPrintOpen(true);
  };

  const handleExportCsv = () => {
    if (!csvEnabled) {
      if (showToast) showToast('CSV export is disabled in School Settings.', 'warning');
      return;
    }
    if (exportLocked || sortedRows.length === 0) return;
    setExportLocked(true);
    const fields = reportData.columns.map((c) => c.key);
    const headerMap: Record<string, string> = {};
    for (const c of reportData.columns) {
      headerMap[c.key] = c.label;
    }
    exportCsv(fields, sortedRows, `edupulse-report-${activeTab}`, headerMap);
    if (showToast) {
      showToast(
        `Exported ${sortedRows.length.toLocaleString()} rows from ${currentTabMeta.label} report.`,
        'success',
      );
    }
    exportTimerRef.current = window.setTimeout(() => setExportLocked(false), 600);
  };

  const handleSaveSnapshot = () => {
    const snapshot: ReportSnapshot = {
      id: generateId('SNAP'),
      title: `${currentTabMeta.label} · ${termFilter === 'All' ? academic.currentTerm || 'All Terms' : termFilter}`,
      tab: activeTab,
      tabLabel: currentTabMeta.label,
      createdAt: new Date().toISOString(),
      createdByRole: role,
      filters: {
        search: search.trim(),
        term: termFilter,
        cls: classFilter,
        status: statusFilter,
      },
      filterSummary,
      rowCount: sortedRows.length,
      kpis: reportData.kpis.map((k) => ({ label: k.label, value: k.value, note: k.note })),
    };

    saveSnapshot(snapshot);
    if (showToast) {
      showToast(`Saved snapshot "${snapshot.title}".`, 'success');
    }
  };

  const handleRestoreSnapshot = (snap: ReportSnapshot) => {
    const targetTab = allowedTabs.find((t) => t.id === snap.tab);
    if (!targetTab) {
      if (showToast) {
        showToast(`Your role (${role}) cannot open ${snap.tabLabel} reports.`, 'warning');
      }
      return;
    }
    setActiveTab(targetTab.id);
    setSearch(snap.filters?.search || '');
    setTermFilter(snap.filters?.term || 'All');
    setClassFilter(snap.filters?.cls || 'All');
    setStatusFilter(snap.filters?.status || 'All');
    setSortConfig({ key: '', direction: 'asc' });
    setPage(1);
    if (showToast) showToast(`Restored filters from "${snap.title}".`, 'success');
  };

  const handleDeleteSnapshot = (snapId: string) => {
    deleteSnapshot(snapId);
    if (showToast) showToast('Deleted report snapshot.', 'default');
  };

  const renderVisualizations = () => {
    const { charts } = reportData;

    if (charts.kind === 'finance') {
      const maxVal = Math.max(
        1,
        ...charts.classBars.map((b) => Math.max(b.expected, b.collected)),
      );
      const radius = 56;
      const circumference = 2 * Math.PI * radius;
      const pct = Math.min(100, Math.max(0, safeNumber(charts.collectionRate, 0)));
      const dashOffset = circumference - (pct / 100) * circumference;

      return (
        <div className="report-charts">
          <section className="card chart-card">
            <div className="card-head">
              <div>
                <h2>Expected vs Collected by Class</h2>
                <p>Comparison of billed term fees against receipts ({currencyCode})</p>
              </div>
              <div className="legend">
                <span>
                  <i className="legend-muted" />
                  Expected
                </span>
                <span>
                  <i />
                  Collected
                </span>
              </div>
            </div>
            {charts.classBars.length > 0 && charts.totalExpected > 0 ? (
              <div className="hbar-list">
                {charts.classBars.map((bar, idx) => {
                  const expW =
                    bar.expected > 0
                      ? Math.min(100, Math.max(2, Math.round((bar.expected / maxVal) * 100)))
                      : 0;
                  const colW =
                    bar.collected > 0
                      ? Math.min(100, Math.max(1, Math.round((bar.collected / maxVal) * 100)))
                      : 0;
                  return (
                    <div className="hbar-item" key={`${bar.label}-${idx}`}>
                      <div className="hbar-meta">
                        <strong title={bar.label}>{bar.label}</strong>
                        <span>
                          {formatCurrency(bar.collected, currencyCode)} /{' '}
                          {formatCurrency(bar.expected, currencyCode)}
                        </span>
                      </div>
                      <div className="hbar-track-dual">
                        {expW > 0 && (
                          <div className="hbar-fill expected" style={{ width: `${expW}%` }} />
                        )}
                        {colW > 0 && (
                          <div className="hbar-fill collected" style={{ width: `${colW}%` }} />
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <EmptyState
                title="No fee data for current filters"
                description="Adjust class, term, or status filters to view class collection comparisons."
              />
            )}
          </section>

          <section className="card chart-card">
            <div className="card-head">
              <div>
                <h2>Collection Progress</h2>
                <p>Overall term fee recovery and invoice status split</p>
              </div>
            </div>
            {charts.totalExpected > 0 ? (
              <div className="ring-layout">
                <div className="ring-wrap">
                  <svg viewBox="0 0 148 148" role="img" aria-label={`Collection rate ${pct}%`}>
                    <circle
                      cx="74"
                      cy="74"
                      r={radius}
                      fill="none"
                      stroke="#e8eef6"
                      strokeWidth="14"
                    />
                    <circle
                      cx="74"
                      cy="74"
                      r={radius}
                      fill="none"
                      stroke="var(--blue)"
                      strokeWidth="14"
                      strokeLinecap="round"
                      strokeDasharray={circumference}
                      strokeDashoffset={dashOffset}
                      transform="rotate(-90 74 74)"
                    />
                    <text x="74" y="70" textAnchor="middle" className="ring-val">
                      {pct}%
                    </text>
                    <text x="74" y="88" textAnchor="middle" className="ring-sub">
                      Collected
                    </text>
                  </svg>
                </div>
                <div className="ring-stats">
                  <div className="ring-stat-row">
                    <span className="dot-swatch green" />
                    <span>Paid invoices</span>
                    <strong>{charts.statusCounts.Paid}</strong>
                  </div>
                  <div className="ring-stat-row">
                    <span className="dot-swatch amber" />
                    <span>Part-paid</span>
                    <strong>{charts.statusCounts['Part-paid']}</strong>
                  </div>
                  <div className="ring-stat-row">
                    <span className="dot-swatch red" />
                    <span>Overdue</span>
                    <strong>{charts.statusCounts.Overdue}</strong>
                  </div>
                  <div className="ring-stat-total">
                    <span>Collected</span>
                    <strong>{formatCurrency(charts.totalCollected, currencyCode)}</strong>
                  </div>
                </div>
              </div>
            ) : (
              <EmptyState
                title="No billing totals yet"
                description="Fee collection progress appears when invoices match your filters."
              />
            )}
          </section>
        </div>
      );
    }

    if (charts.kind === 'academic') {
      const grades: GradeLetter[] = ['A', 'B', 'C', 'D', 'E'];
      const maxCount = Math.max(1, ...grades.map((g) => charts.gradeCounts[g] || 0));

      return (
        <div className="report-charts">
          <section className="card chart-card">
            <div className="card-head">
              <div>
                <h2>Grade Distribution (A–E)</h2>
                <p>Count of assessment records per configured grade band</p>
              </div>
            </div>
            {charts.totalRecords > 0 ? (
              <div className="svg-bar-wrap">
                <svg
                  viewBox="0 0 360 185"
                  role="img"
                  aria-label="Grade distribution bar chart from A to E"
                >
                  <line x1="24" y1="148" x2="336" y2="148" stroke="#dfe6ef" strokeWidth="1" />
                  {grades.map((g, idx) => {
                    const count = charts.gradeCounts[g] || 0;
                    const barH = Math.round((count / maxCount) * 108);
                    const x = 40 + idx * 62;
                    const y = 148 - barH;
                    return (
                      <g key={g}>
                        <rect
                          x={x}
                          y={y}
                          width="36"
                          height={Math.max(count > 0 ? 4 : 0, barH)}
                          rx="6"
                          fill={GRADE_COLORS[g]}
                        />
                        <text
                          x={x + 18}
                          y={Math.max(16, y - 6)}
                          textAnchor="middle"
                          className="svg-bar-val"
                        >
                          {count}
                        </text>
                        <text x={x + 18} y="168" textAnchor="middle" className="svg-bar-lbl">
                          Grade {g}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>
            ) : (
              <EmptyState
                title="No assessment scores"
                description="Adjust filters or add results to see grade distribution."
              />
            )}
          </section>

          <section className="card chart-card">
            <div className="card-head">
              <div>
                <h2>Subject Pass Rate</h2>
                <p>Share of entries meeting the {academic.thresholds?.D ?? 50}% pass threshold</p>
              </div>
            </div>
            {charts.subjectBars.length > 0 ? (
              <div className="hbar-list">
                {charts.subjectBars.map((s, idx) => (
                  <div className="hbar-item" key={`${s.label}-${idx}`}>
                    <div className="hbar-meta">
                      <strong title={s.label}>{s.label}</strong>
                      <span>
                        {s.rate}% pass · Avg {s.avg}% ({s.count})
                      </span>
                    </div>
                    <div className="hbar-track">
                      <div
                        className={`hbar-fill ${s.rate >= 70 ? 'green' : s.rate >= 50 ? 'amber' : 'red'}`}
                        style={{ width: `${Math.min(100, Math.max(0, s.rate))}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState title="No subject data" description="No subjects match current filters." />
            )}
          </section>
        </div>
      );
    }

    if (charts.kind === 'attendance') {
      const { split, classBars } = charts;
      return (
        <div className="report-charts">
          <section className="card chart-card">
            <div className="card-head">
              <div>
                <h2>Attendance Status Split</h2>
                <p>Distribution across Present, Late, and Absent entries</p>
              </div>
            </div>
            {split.total > 0 ? (
              <div className="stacked-wrap">
                <div
                  className="stacked-bar"
                  role="img"
                  aria-label={`Present ${split.presentRate}%, Late ${split.lateRate}%, Absent ${split.absentRate}%`}
                >
                  {split.present > 0 && (
                    <div
                      className="stacked-seg green"
                      style={{ width: `${split.presentRate}%` }}
                      title={`Present: ${split.present} (${split.presentRate}%)`}
                    />
                  )}
                  {split.late > 0 && (
                    <div
                      className="stacked-seg amber"
                      style={{ width: `${split.lateRate}%` }}
                      title={`Late: ${split.late} (${split.lateRate}%)`}
                    />
                  )}
                  {split.absent > 0 && (
                    <div
                      className="stacked-seg red"
                      style={{ width: `${split.absentRate}%` }}
                      title={`Absent: ${split.absent} (${split.absentRate}%)`}
                    />
                  )}
                </div>
                <div className="stacked-legend">
                  <div className="ring-stat-row">
                    <span className="dot-swatch green" />
                    <span>Present</span>
                    <strong>
                      {split.present} ({split.presentRate}%)
                    </strong>
                  </div>
                  <div className="ring-stat-row">
                    <span className="dot-swatch amber" />
                    <span>Late</span>
                    <strong>
                      {split.late} ({split.lateRate}%)
                    </strong>
                  </div>
                  <div className="ring-stat-row">
                    <span className="dot-swatch red" />
                    <span>Absent</span>
                    <strong>
                      {split.absent} ({split.absentRate}%)
                    </strong>
                  </div>
                </div>
              </div>
            ) : (
              <EmptyState
                title="No attendance entries"
                description="No attendance records match current filters."
              />
            )}
          </section>

          <section className="card chart-card">
            <div className="card-head">
              <div>
                <h2>Class Attendance Breakdown</h2>
                <p>Present rate across filtered classes</p>
              </div>
            </div>
            {classBars.length > 0 ? (
              <div className="hbar-list">
                {classBars.map((c, idx) => (
                  <div className="hbar-item" key={`${c.label}-${idx}`}>
                    <div className="hbar-meta">
                      <strong title={c.label}>{c.label}</strong>
                      <span>
                        {c.rate}% present ({c.present}/{c.total})
                      </span>
                    </div>
                    <div className="hbar-track">
                      <div
                        className={`hbar-fill ${c.rate >= 85 ? 'green' : c.rate >= 65 ? 'amber' : 'red'}`}
                        style={{ width: `${Math.min(100, Math.max(0, c.rate))}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState
                title="No class breakdown"
                description="Adjust filters to view attendance by class."
              />
            )}
          </section>
        </div>
      );
    }

    const radius = 54;
    const circumference = 2 * Math.PI * radius;
    let cumulative = 0;
    const segments = charts.channelBreakdown.map((ch, idx) => {
      const fraction = charts.totalVolume > 0 ? ch.volume / charts.totalVolume : 0;
      const length = fraction * circumference;
      const seg = {
        ...ch,
        color: DONUT_COLORS[idx % DONUT_COLORS.length],
        dasharray: `${length} ${Math.max(0, circumference - length)}`,
        dashoffset: -cumulative,
      };
      cumulative += length;
      return seg;
    });

    return (
      <div className="report-charts">
        <section className="card chart-card">
          <div className="card-head">
            <div>
              <h2>Payment Channel Share</h2>
              <p>Volume distribution across payment methods</p>
            </div>
          </div>
          {charts.totalVolume > 0 ? (
            <div className="ring-layout">
              <div className="ring-wrap">
                <svg viewBox="0 0 148 148" role="img" aria-label="Payment channel donut chart">
                  <circle
                    cx="74"
                    cy="74"
                    r={radius}
                    fill="none"
                    stroke="#edf1f7"
                    strokeWidth="18"
                  />
                  {segments.map((seg, idx) => (
                    <circle
                      key={`${seg.label}-${idx}`}
                      cx="74"
                      cy="74"
                      r={radius}
                      fill="none"
                      stroke={seg.color}
                      strokeWidth="18"
                      strokeDasharray={seg.dasharray}
                      strokeDashoffset={seg.dashoffset}
                      transform="rotate(-90 74 74)"
                    />
                  ))}
                  <text x="74" y="70" textAnchor="middle" className="ring-val sm">
                    {charts.totalCount}
                  </text>
                  <text x="74" y="86" textAnchor="middle" className="ring-sub">
                    Receipts
                  </text>
                </svg>
              </div>
              <div className="ring-stats">
                {segments.map((seg, idx) => (
                  <div className="ring-stat-row" key={`${seg.label}-${idx}`}>
                    <span className="dot-swatch" style={{ background: seg.color }} />
                    <span>{seg.label}</span>
                    <strong>{seg.share}%</strong>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <EmptyState
              title="No payment volume"
              description="No transactions match the current filters."
            />
          )}
        </section>

        <section className="card chart-card">
          <div className="card-head">
            <div>
              <h2>Channel Breakdown Summary</h2>
              <p>Receipts and total volume by payment method</p>
            </div>
          </div>
          {segments.length > 0 ? (
            <div className="hbar-list">
              {segments.map((seg, idx) => (
                <div className="hbar-item" key={`${seg.label}-${idx}`}>
                  <div className="hbar-meta">
                    <strong>{seg.label}</strong>
                    <span>
                      {formatCurrency(seg.volume, currencyCode)} · {seg.count} tx ({seg.share}%)
                    </span>
                  </div>
                  <div className="hbar-track">
                    <div
                      className="hbar-fill"
                      style={{
                        width: `${Math.min(100, Math.max(0, seg.share))}%`,
                        background: seg.color,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState
              title="No channels found"
              description="Try clearing filters to inspect payment channels."
            />
          )}
        </section>
      </div>
    );
  };

  return (
    <div className="reports-page">
      <div className="page-head no-print">
        <div>
          <div className="eyebrow">
            {profile.schoolName || 'Adom Academy'} · {academic.academicYear || '2026/27'}{' '}
            {academic.currentTerm || 'Term 1'}
          </div>
          <h1>Reports & Analytics</h1>
          <p>
            {role === 'Bursar'
              ? 'Financial fee collection and payment reconciliation reports.'
              : 'Live school-wide executive, academic, attendance, and financial reports.'}
          </p>
        </div>
        <div className="head-actions">
          <button type="button" className="btn" onClick={handleSaveSnapshot}>
            Save Snapshot
          </button>
          <button
            type="button"
            className="btn"
            disabled={!csvEnabled || sortedRows.length === 0 || exportLocked}
            title={
              !csvEnabled ? 'CSV export is disabled in Settings' : 'Export filtered report rows'
            }
            onClick={handleExportCsv}
          >
            Export CSV
          </button>
          <button type="button" className="btn primary" onClick={openPrintPreview}>
            Print / Preview
          </button>
        </div>
      </div>

      <div className="tab-strip no-print" role="tablist" aria-label="Report categories">
        {allowedTabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            className={`tab-pill ${activeTab === tab.id ? 'active' : ''}`}
            onClick={() => {
              setActiveTab(tab.id);
              setStatusFilter('All');
              setSortConfig({ key: '', direction: 'asc' });
            }}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <section className="card filter-card no-print">
        <div className="report-filters">
          <label className="search">
            <span aria-hidden="true">⌕</span>
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={`Search ${currentTabMeta.label.toLowerCase()}...`}
              aria-label="Search report records"
            />
          </label>

          <select
            className="filter"
            aria-label="Filter by term"
            value={termFilter}
            onChange={(e) => setTermFilter(e.target.value)}
          >
            {termOptions.map((t) => (
              <option key={t} value={t}>
                {t === 'All' ? 'All Terms' : t}
              </option>
            ))}
          </select>

          <select
            className="filter"
            aria-label="Filter by class"
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value)}
          >
            {classOptions.map((c) => (
              <option key={c} value={c}>
                {c === 'All' ? 'All Classes' : c}
              </option>
            ))}
          </select>

          <select
            className="filter"
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            {statusOptions.map((st) => (
              <option key={st} value={st}>
                {st === 'All'
                  ? activeTab === 'academic'
                    ? 'All Grades'
                    : 'All Statuses'
                  : st}
              </option>
            ))}
          </select>

          {hasActiveFilters && (
            <button type="button" className="btn soft" onClick={clearFilters}>
              Clear Filters
            </button>
          )}
        </div>
      </section>

      <div className="kpis no-print">
        {reportData.kpis.map((kpi) => (
          <div className="kpi" key={kpi.label}>
            <div className="kpi-top">
              <span>{kpi.label}</span>
              <span className="kpi-icon" aria-hidden="true">
                ↗
              </span>
            </div>
            <div className="kpi-value">{kpi.value}</div>
            <div className="kpi-note">
              <span className="positive">{kpi.note}</span>
            </div>
          </div>
        ))}
      </div>

      <div className="no-print">{renderVisualizations()}</div>

      <section className="card no-print">
        <div className="card-head">
          <div>
            <h2>{currentTabMeta.label} Breakdown</h2>
            <p>
              {sortedRows.length.toLocaleString()} matching rows · Click column headers to sort
            </p>
          </div>
        </div>

        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                {reportData.columns.map((col) => {
                  const isSorted = sortConfig.key === col.key;
                  const ariaSort: 'ascending' | 'descending' | 'none' = isSorted
                    ? sortConfig.direction === 'asc'
                      ? 'ascending'
                      : 'descending'
                    : 'none';
                  return (
                    <th key={col.key} aria-sort={ariaSort}>
                      <button
                        type="button"
                        className={`sort-btn ${isSorted ? 'active' : ''}`}
                        onClick={() => handleSort(col.key)}
                      >
                        <span>{col.label}</span>
                        <span className="sort-arrow" aria-hidden="true">
                          {isSorted ? (sortConfig.direction === 'asc' ? '↑' : '↓') : '↕'}
                        </span>
                      </button>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {pagedRows.map((row, idx) => (
                <tr key={row._key || idx}>
                  {reportData.columns.map((col) => (
                    <td key={col.key}>
                      {col.badge ? <Badge value={row[col.key]} /> : String(row[col.key] ?? '—')}
                    </td>
                  ))}
                </tr>
              ))}
              {pagedRows.length === 0 && (
                <tr>
                  <td colSpan={reportData.columns.length}>
                    <EmptyState
                      title="No records match the current report filters"
                      description="Try clearing one or more filters to view institutional data."
                      actionLabel={hasActiveFilters ? 'Clear Filters' : undefined}
                      onAction={hasActiveFilters ? clearFilters : undefined}
                    />
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <Pagination
          page={safePage}
          pageSize={pageSize}
          totalItems={sortedRows.length}
          onPageChange={setPage}
          onPageSizeChange={(nextSize) => {
            setPageSize(nextSize);
            setPage(1);
          }}
        />
      </section>

      <section className="card snapshots-card no-print">
        <div className="card-head">
          <div>
            <h2>Saved Report Snapshots</h2>
            <p>
              Lightweight KPI bookmarks stored locally ({snapshots.length} / {MAX_REPORT_SNAPSHOTS})
            </p>
          </div>
          <button type="button" className="btn soft" onClick={handleSaveSnapshot}>
            + Save Current View
          </button>
        </div>

        {snapshots.length > 0 ? (
          <div className="snapshot-grid">
            {snapshots.map((snap) => (
              <article className="snapshot-item" key={snap.id}>
                <div className="snapshot-top">
                  <div>
                    <strong title={snap.title}>{snap.title}</strong>
                    <div className="snapshot-meta">
                      <span>{formatShortDateTime(snap.createdAt)}</span>
                      <span>·</span>
                      <span>{snap.createdByRole}</span>
                      <span>·</span>
                      <span>{snap.rowCount ?? 0} rows</span>
                    </div>
                  </div>
                  <Badge value={snap.tabLabel || snap.tab} tone="blue" />
                </div>

                {Array.isArray(snap.kpis) && snap.kpis.length > 0 && (
                  <div className="snapshot-kpis">
                    {snap.kpis.slice(0, 4).map((k, kIdx) => (
                      <div key={`${k.label}-${kIdx}`}>
                        <span>{k.label}</span>
                        <b>{k.value}</b>
                      </div>
                    ))}
                  </div>
                )}

                <div className="snapshot-actions">
                  <button
                    type="button"
                    className="btn soft"
                    onClick={() => handleRestoreSnapshot(snap)}
                  >
                    Restore Filters
                  </button>
                  <button
                    type="button"
                    className="btn"
                    onClick={() => setSnapshotPreview(snap)}
                  >
                    Preview
                  </button>
                  <button
                    type="button"
                    className="btn danger"
                    onClick={() => handleDeleteSnapshot(snap.id)}
                  >
                    Delete
                  </button>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <EmptyState
            title="No saved snapshots yet"
            description="Save a snapshot of your current filters and KPIs to revisit or print anytime."
            actionLabel="Save current snapshot"
            onAction={handleSaveSnapshot}
          />
        )}
      </section>

      <PrintPreviewModal
        isOpen={printOpen}
        onClose={() => setPrintOpen(false)}
        title={`${currentTabMeta.label} Report`}
        subtitle={`Official school report generated from EduPulse Ghana (${sortedRows.length.toLocaleString()} records)`}
        settings={settings}
        role={role}
        filterSummary={filterSummary}
        kpis={reportData.kpis}
        columns={reportData.columns}
        rows={sortedRows}
        generatedAt={printGeneratedAt}
      />

      <PrintPreviewModal
        isOpen={Boolean(snapshotPreview)}
        onClose={() => setSnapshotPreview(null)}
        title={snapshotPreview?.title || 'Saved Snapshot'}
        subtitle={`Saved snapshot (${snapshotPreview?.rowCount ?? 0} rows at capture time)`}
        settings={settings}
        role={snapshotPreview?.createdByRole || role}
        filterSummary={snapshotPreview?.filterSummary || 'Default filters'}
        kpis={Array.isArray(snapshotPreview?.kpis) ? snapshotPreview.kpis : []}
        columns={[]}
        rows={[]}
        generatedAt={formatShortDateTime(snapshotPreview?.createdAt)}
        isSnapshot
      />
    </div>
  );
}
