import {
  apiFetch,
  backendRoleToUiRole,
  getStoredSession,
  type BackendRole,
} from './apiClient';
import { DEFAULT_SETTINGS, createSeedDb } from './data';
import { formatCurrency, parseCurrency } from './utils';
import type {
  AnnouncementRecord,
  AnyRecord,
  AttendanceRecord,
  CalendarRecord,
  CollectionKey,
  CurrencyCode,
  EduPulseDb,
  FeeRecord,
  MomoProvider,
  PageSizeOption,
  PaymentChannel,
  PaymentRecord,
  ReportKpi,
  ReportSnapshot,
  ReportSnapshotFilters,
  ResultRecord,
  SchoolSettings,
  SettingsAuditEntry,
  SettingsDiffItem,
  StudentRecord,
  TeacherRecord,
} from './types';

// Internal maps bridging UI record codes/indexes to PostgreSQL CUID primary keys
const recordDbIds: Record<CollectionKey, Map<string, string>> = {
  students: new Map(),
  teachers: new Map(),
  attendance: new Map(),
  results: new Map(),
  fees: new Map(),
  payments: new Map(),
  announcements: new Map(),
  calendar: new Map(),
};

const studentCodeToDbId = new Map<string, string>();
const studentNameToDbId = new Map<string, string>();

interface PaginatedApiResponse<T> {
  data: T[];
  meta: { page: number; pageSize: number; total: number; totalPages: number };
}

interface BackendStudent {
  id: string;
  studentCode: string;
  fullName: string;
  className: string;
  guardianName: string;
  guardianPhone: string;
  photoUrl?: string | null;
  status: string;
}

interface BackendTeacher {
  id: string;
  teacherCode: string;
  fullName: string;
  subject: string;
  className: string;
  phone: string;
  photoUrl?: string | null;
  status: string;
}

interface BackendAttendance {
  id: string;
  studentId: string;
  className: string;
  term: string;
  date: string;
  status: string;
  student?: { id: string; studentCode: string; fullName: string };
}

interface BackendResult {
  id: string;
  studentId: string;
  className: string;
  term: string;
  subject: string;
  caScore: number;
  examScore: number;
  totalScore: number;
  grade: string;
  student?: { id: string; studentCode: string; fullName: string };
}

interface BackendFee {
  id: string;
  invoiceCode: string;
  studentId: string;
  className: string;
  term: string;
  amountPesewas: number;
  paidPesewas: number;
  balancePesewas: number;
  status: string;
  student?: { id: string; studentCode: string; fullName: string };
}

interface BackendPayment {
  id: string;
  receiptCode: string;
  studentId: string;
  term: string;
  method: string;
  amountPesewas: number;
  paidAt: string;
  status: string;
  student?: { id: string; studentCode: string; fullName: string; className?: string };
}

interface BackendAnnouncement {
  id: string;
  code: string;
  title: string;
  publishedAt: string;
  audience: string;
  status: string;
}

interface BackendCalendarEvent {
  id: string;
  code: string;
  title: string;
  eventDate: string;
  type: string;
  audience: string;
}

interface BackendSettingsPayload {
  profile: {
    schoolName: string;
    location: string;
    institutionCode: string;
    motto: string;
    contactEmail: string;
    contactPhone: string;
    headmasterName: string;
    bursarName: string;
    brandColor: string;
    logoUrl?: string | null;
  };
  settings: {
    academicYear: string;
    currentTerm: string;
    terms: string[];
    termStartDate: string;
    termEndDate: string;
    caWeight: number;
    examWeight: number;
    gradeAThreshold: number;
    gradeBThreshold: number;
    gradeCThreshold: number;
    gradeDThreshold: number;
    currencyCode: string;
    defaultTermFeePesewas: number;
    paymentGraceDays: number;
    allowPartPayment: boolean;
    acceptedChannels: string[];
    momoProvider: string;
    momoMerchantId: string;
    invoicePrefix: string;
    receiptPrefix: string;
    lateFeePenaltyPercent: number;
    compactMode: boolean;
    rowsPerPageDefault: number;
    enableCsvExport: boolean;
    portalNotice: string;
    smsFeeReminders: boolean;
    smsAttendanceAlerts: boolean;
    emailWeeklyDigest: boolean;
    portalMaintenanceLock: boolean;
  };
}

interface BackendAuditLog {
  id: string;
  createdAt: string;
  actorName: string;
  actorRole: BackendRole;
  section?: string | null;
  summary: string;
  changesJson: SettingsDiffItem[];
}

interface BackendSnapshot {
  id: string;
  title: string;
  tab: string;
  tabLabel: string;
  createdAt: string;
  createdByRole: BackendRole;
  summaryNote?: string | null;
  filterSummary: string;
  rowCount: number;
  filtersJson: ReportSnapshotFilters;
  kpisJson: ReportKpi[];
}

function toIsoDate(val?: string): string {
  if (!val) return new Date().toISOString().slice(0, 10);
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return String(val).slice(0, 10);
  return d.toISOString().slice(0, 10);
}

function mapRecordStatusFromBackend(s: string): string {
  const map: Record<string, string> = {
    ACTIVE: 'Active',
    INACTIVE: 'Inactive',
    SUSPENDED: 'Suspended',
    GRADUATED: 'Graduated',
  };
  return map[s] || s;
}

function mapRecordStatusToBackend(s?: unknown): string {
  const normalized = String(s || 'Active').trim().toUpperCase();
  if (['ACTIVE', 'INACTIVE', 'SUSPENDED', 'GRADUATED'].includes(normalized)) return normalized;
  return 'ACTIVE';
}

function mapAttendanceStatusFromBackend(s: string): string {
  const map: Record<string, string> = {
    PRESENT: 'Present',
    ABSENT: 'Absent',
    LATE: 'Late',
    EXCUSED: 'Excused',
  };
  return map[s] || s;
}

function mapAttendanceStatusToBackend(s?: unknown): string {
  const normalized = String(s || 'Present').trim().toUpperCase();
  if (['PRESENT', 'ABSENT', 'LATE', 'EXCUSED'].includes(normalized)) return normalized;
  return 'PRESENT';
}

function mapFeeStatusFromBackend(s: string): string {
  const map: Record<string, string> = {
    PAID: 'Paid',
    PART_PAID: 'Part-paid',
    UNPAID: 'Unpaid',
    OVERDUE: 'Overdue',
    WAIVED: 'Waived',
  };
  return map[s] || s;
}

function mapFeeStatusToBackend(s?: unknown): string | undefined {
  const v = String(s || '').trim().toLowerCase();
  if (v === 'paid') return 'PAID';
  if (v === 'part-paid' || v === 'part_paid') return 'PART_PAID';
  if (v === 'unpaid') return 'UNPAID';
  if (v === 'overdue') return 'OVERDUE';
  if (v === 'waived') return 'WAIVED';
  return undefined;
}

function mapPaymentMethodFromBackend(m: string): PaymentChannel {
  const map: Record<string, PaymentChannel> = {
    MOBILE_MONEY: 'Mobile Money',
    BANK_TRANSFER: 'Bank Transfer',
    CASH: 'Cash',
    CARD: 'Card',
  };
  return map[m] || 'Mobile Money';
}

function mapPaymentMethodToBackend(m?: unknown): string {
  const v = String(m || '').trim().toLowerCase();
  if (v.includes('bank')) return 'BANK_TRANSFER';
  if (v.includes('cash')) return 'CASH';
  if (v.includes('card')) return 'CARD';
  return 'MOBILE_MONEY';
}

function mapPaymentStatusFromBackend(s: string): string {
  const map: Record<string, string> = {
    PENDING: 'Pending',
    SUCCESSFUL: 'Successful',
    FAILED: 'Failed',
    REVERSED: 'Reversed',
  };
  return map[s] || s;
}

function mapPaymentStatusToBackend(s?: unknown): string {
  const v = String(s || 'Successful').trim().toUpperCase();
  if (['PENDING', 'SUCCESSFUL', 'FAILED', 'REVERSED'].includes(v)) return v;
  return 'SUCCESSFUL';
}

function mapAnnouncementStatusFromBackend(s: string): string {
  const map: Record<string, string> = {
    DRAFT: 'Draft',
    PUBLISHED: 'Published',
    ARCHIVED: 'Archived',
  };
  return map[s] || s;
}

function mapAnnouncementStatusToBackend(s?: unknown): string {
  const v = String(s || 'Published').trim().toUpperCase();
  if (['DRAFT', 'PUBLISHED', 'ARCHIVED'].includes(v)) return v;
  return 'PUBLISHED';
}

function mapCalendarTypeFromBackend(t: string): string {
  const map: Record<string, string> = {
    ACADEMIC: 'Academic',
    EXAMINATION: 'Examination',
    MEETING: 'Meeting',
    HOLIDAY: 'Holiday',
    SPORTS: 'Sports',
    OTHER: 'Other',
  };
  return map[t] || t;
}

function mapCalendarTypeToBackend(t?: unknown): string {
  const v = String(t || 'Academic').trim().toUpperCase();
  if (['ACADEMIC', 'EXAMINATION', 'MEETING', 'HOLIDAY', 'SPORTS', 'OTHER'].includes(v)) return v;
  return 'ACADEMIC';
}

function recordLookupKey(store: CollectionKey, rec: AnyRecord): string {
  if (store === 'attendance') {
    return `${String(rec.id || '')}|${String(rec.date || '')}`;
  }
  if (store === 'results') {
    return `${String(rec.id || '')}|${String(rec.term || '')}|${String(rec.subject || '')}`;
  }
  return String(rec.id || '');
}

function resolveStudentDbId(rec: AnyRecord): string | null {
  const code = String(rec.id || '').trim();
  const name = String(rec.name || '').trim().toLowerCase();
  return studentCodeToDbId.get(code) ?? studentNameToDbId.get(name) ?? null;
}

function mapSettingsFromBackend(payload: BackendSettingsPayload): SchoolSettings {
  const s = payload.settings;
  const p = payload.profile;
  return {
    profile: {
      schoolName: p.schoolName || DEFAULT_SETTINGS.profile.schoolName,
      location: p.location || DEFAULT_SETTINGS.profile.location,
      institutionCode: p.institutionCode || DEFAULT_SETTINGS.profile.institutionCode,
      motto: p.motto ?? '',
      contactEmail: p.contactEmail || DEFAULT_SETTINGS.profile.contactEmail,
      contactPhone: p.contactPhone || DEFAULT_SETTINGS.profile.contactPhone,
      headmasterName: p.headmasterName || DEFAULT_SETTINGS.profile.headmasterName,
      bursarName: p.bursarName || DEFAULT_SETTINGS.profile.bursarName,
      brandColor: p.brandColor || DEFAULT_SETTINGS.profile.brandColor,
      logoUrl: p.logoUrl ?? null,
    },
    academic: {
      academicYear: s.academicYear,
      currentTerm: s.currentTerm,
      terms: s.terms?.length ? s.terms : DEFAULT_SETTINGS.academic.terms,
      termStartDate: toIsoDate(s.termStartDate),
      termEndDate: toIsoDate(s.termEndDate),
      caWeight: s.caWeight,
      examWeight: s.examWeight,
      thresholds: {
        A: s.gradeAThreshold,
        B: s.gradeBThreshold,
        C: s.gradeCThreshold,
        D: s.gradeDThreshold,
      },
    },
    finance: {
      currencyCode: (s.currencyCode as CurrencyCode) || 'GHS',
      defaultTermFee: Math.round(s.defaultTermFeePesewas / 100),
      paymentGraceDays: s.paymentGraceDays,
      allowPartPayment: s.allowPartPayment,
      acceptedChannels: s.acceptedChannels.map(mapPaymentMethodFromBackend),
      momoProvider: (s.momoProvider as MomoProvider) || 'MTN MoMo',
      momoMerchantId: s.momoMerchantId,
      invoicePrefix: s.invoicePrefix,
      receiptPrefix: s.receiptPrefix,
      lateFeePenaltyPercent: s.lateFeePenaltyPercent,
    },
    controls: {
      compactMode: s.compactMode,
      rowsPerPageDefault: ([10, 25, 50, 100].includes(s.rowsPerPageDefault)
        ? s.rowsPerPageDefault
        : 25) as PageSizeOption,
      enableCsvExport: s.enableCsvExport,
      portalNotice: s.portalNotice,
      smsFeeReminders: s.smsFeeReminders,
      smsAttendanceAlerts: s.smsAttendanceAlerts,
      emailWeeklyDigest: s.emailWeeklyDigest,
      portalMaintenanceLock: s.portalMaintenanceLock,
    },
  };
}

async function safeGet<T>(path: string, fallback: T): Promise<T> {
  try {
    return await apiFetch<T>(path);
  } catch {
    return fallback;
  }
}

async function fetchAllPages<T>(basePath: string, maxPages = 10): Promise<PaginatedApiResponse<T>> {
  const empty: PaginatedApiResponse<T> = {
    data: [],
    meta: { page: 1, pageSize: 100, total: 0, totalPages: 1 },
  };
  const sep = basePath.includes('?') ? '&' : '?';
  const first = await safeGet<PaginatedApiResponse<T>>(
    `${basePath}${sep}page=1&pageSize=100`,
    empty,
  );
  const totalPages = Math.min(Math.max(1, first.meta?.totalPages || 1), maxPages);
  if (totalPages <= 1) {
    return first;
  }

  const pageRequests: Array<Promise<PaginatedApiResponse<T>>> = [];
  for (let p = 2; p <= totalPages; p += 1) {
    pageRequests.push(
      safeGet<PaginatedApiResponse<T>>(`${basePath}${sep}page=${p}&pageSize=100`, empty),
    );
  }
  const rest = await Promise.all(pageRequests);
  const merged = [...first.data, ...rest.flatMap((r) => r.data)];
  return {
    data: merged,
    meta: {
      page: 1,
      pageSize: merged.length || 100,
      total: first.meta?.total ?? merged.length,
      totalPages: first.meta?.totalPages ?? totalPages,
    },
  };
}

export async function loadDbFromBackend(): Promise<EduPulseDb> {
  const session = getStoredSession();
  if (!session) {
    return createSeedDb();
  }

  const role = session.user.role;
  const emptyPage = <T,>(): PaginatedApiResponse<T> => ({
    data: [],
    meta: { page: 1, pageSize: 100, total: 0, totalPages: 1 },
  });

  const canReadTeachers = role === 'HEADMASTER' || role === 'TEACHER' || role === 'BURSAR';
  const canReadAcademic =
    role === 'HEADMASTER' || role === 'TEACHER' || role === 'STUDENT' || role === 'PARENT';
  const canReadFinance = role === 'HEADMASTER' || role === 'BURSAR' || role === 'PARENT';
  const canReadAudit = role === 'HEADMASTER';
  const canReadSnapshots = role === 'HEADMASTER' || role === 'BURSAR';

  const [
    settingsRes,
    studentsRes,
    teachersRes,
    attendanceRes,
    resultsRes,
    feesRes,
    paymentsRes,
    announcementsRes,
    calendarRes,
    auditRes,
    snapshotsRes,
  ] = await Promise.all([
    safeGet<BackendSettingsPayload | null>('/settings', null),
    fetchAllPages<BackendStudent>('/students'),
    canReadTeachers
      ? fetchAllPages<BackendTeacher>('/teachers')
      : Promise.resolve(emptyPage<BackendTeacher>()),
    canReadAcademic
      ? fetchAllPages<BackendAttendance>('/attendance')
      : Promise.resolve(emptyPage<BackendAttendance>()),
    canReadAcademic
      ? fetchAllPages<BackendResult>('/results')
      : Promise.resolve(emptyPage<BackendResult>()),
    canReadFinance
      ? fetchAllPages<BackendFee>('/fees')
      : Promise.resolve(emptyPage<BackendFee>()),
    canReadFinance
      ? fetchAllPages<BackendPayment>('/payments')
      : Promise.resolve(emptyPage<BackendPayment>()),
    fetchAllPages<BackendAnnouncement>('/announcements'),
    fetchAllPages<BackendCalendarEvent>('/calendar'),
    canReadAudit
      ? safeGet<{ data: BackendAuditLog[] }>('/settings/audit', { data: [] })
      : Promise.resolve({ data: [] as BackendAuditLog[] }),
    canReadSnapshots
      ? safeGet<{ data: BackendSnapshot[] }>('/reports/snapshots', { data: [] })
      : Promise.resolve({ data: [] as BackendSnapshot[] }),
  ]);

  const settings = settingsRes ? mapSettingsFromBackend(settingsRes) : DEFAULT_SETTINGS;
  const currency = settings.finance.currencyCode || 'GHS';

  // Reset ID registries
  for (const map of Object.values(recordDbIds)) map.clear();
  studentCodeToDbId.clear();
  studentNameToDbId.clear();

  // Compute student attendance rate from fetched attendance rows
  const attendanceStats = new Map<string, { total: number; present: number }>();
  for (const row of attendanceRes.data) {
    const stat = attendanceStats.get(row.studentId) ?? { total: 0, present: 0 };
    stat.total += 1;
    if (row.status === 'PRESENT' || row.status === 'LATE') stat.present += 1;
    attendanceStats.set(row.studentId, stat);
  }

  const students: StudentRecord[] = studentsRes.data.map((s) => {
    recordDbIds.students.set(s.studentCode, s.id);
    studentCodeToDbId.set(s.studentCode, s.id);
    studentNameToDbId.set(s.fullName.trim().toLowerCase(), s.id);
    const stat = attendanceStats.get(s.id);
    const pct = stat && stat.total > 0 ? Math.round((stat.present / stat.total) * 100) : 100;
    return {
      id: s.studentCode,
      name: s.fullName,
      class: s.className,
      guardian: s.guardianName,
      phone: s.guardianPhone,
      attendance: `${pct}%`,
      status: mapRecordStatusFromBackend(s.status),
      photoUrl: s.photoUrl ?? null,
    };
  });

  const teachers: TeacherRecord[] = teachersRes.data.map((t) => {
    recordDbIds.teachers.set(t.teacherCode, t.id);
    return {
      id: t.teacherCode,
      name: t.fullName,
      subject: t.subject,
      class: t.className,
      phone: t.phone,
      status: mapRecordStatusFromBackend(t.status),
      photoUrl: t.photoUrl ?? null,
    };
  });

  const attendance: AttendanceRecord[] = attendanceRes.data.map((a) => {
    const studentCode = a.student?.studentCode || a.studentId;
    const date = toIsoDate(a.date);
    recordDbIds.attendance.set(`${studentCode}|${date}`, a.id);
    return {
      id: studentCode,
      name: a.student?.fullName || studentCode,
      class: a.className,
      term: a.term,
      date,
      status: mapAttendanceStatusFromBackend(a.status),
    };
  });

  const results: ResultRecord[] = resultsRes.data.map((r) => {
    const studentCode = r.student?.studentCode || r.studentId;
    recordDbIds.results.set(`${studentCode}|${r.term}|${r.subject}`, r.id);
    return {
      id: studentCode,
      name: r.student?.fullName || studentCode,
      class: r.className,
      term: r.term,
      subject: r.subject,
      ca: r.caScore,
      exam: r.examScore,
      total: r.totalScore,
      grade: r.grade,
    };
  });

  const fees: FeeRecord[] = feesRes.data.map((f) => {
    recordDbIds.fees.set(f.invoiceCode, f.id);
    return {
      id: f.invoiceCode,
      name: f.student?.fullName || f.studentId,
      class: f.className,
      term: f.term,
      amount: formatCurrency(f.amountPesewas / 100, currency),
      paid: formatCurrency(f.paidPesewas / 100, currency),
      balance: formatCurrency(f.balancePesewas / 100, currency),
      status: mapFeeStatusFromBackend(f.status),
    };
  });

  const payments: PaymentRecord[] = paymentsRes.data.map((p) => {
    recordDbIds.payments.set(p.receiptCode, p.id);
    return {
      id: p.receiptCode,
      name: p.student?.fullName || p.studentId,
      class: p.student?.className,
      term: p.term,
      method: mapPaymentMethodFromBackend(p.method),
      amount: formatCurrency(p.amountPesewas / 100, currency),
      date: toIsoDate(p.paidAt),
      status: mapPaymentStatusFromBackend(p.status),
    };
  });

  const announcements: AnnouncementRecord[] = announcementsRes.data.map((a) => {
    recordDbIds.announcements.set(a.code, a.id);
    return {
      id: a.code,
      name: a.title,
      date: toIsoDate(a.publishedAt),
      audience: a.audience,
      status: mapAnnouncementStatusFromBackend(a.status),
    };
  });

  const calendar: CalendarRecord[] = calendarRes.data.map((c) => {
    recordDbIds.calendar.set(c.code, c.id);
    return {
      id: c.code,
      name: c.title,
      date: toIsoDate(c.eventDate),
      type: mapCalendarTypeFromBackend(c.type),
      audience: c.audience,
    };
  });

  const settingsAudit: SettingsAuditEntry[] = auditRes.data.map((a) => ({
    id: a.id,
    timestamp: a.createdAt,
    actor: a.actorName,
    role: backendRoleToUiRole(a.actorRole),
    section: a.section ?? undefined,
    summary: a.summary,
    changes: Array.isArray(a.changesJson) ? a.changesJson : [],
  }));

  const reportSnapshots: ReportSnapshot[] = snapshotsRes.data.map((snap) => ({
    id: snap.id,
    title: snap.title,
    tab: snap.tab,
    tabLabel: snap.tabLabel,
    createdAt: snap.createdAt,
    createdByRole: backendRoleToUiRole(snap.createdByRole),
    summaryNote: snap.summaryNote ?? undefined,
    filterSummary: snap.filterSummary,
    rowCount: snap.rowCount,
    filters: snap.filtersJson,
    kpis: Array.isArray(snap.kpisJson) ? snap.kpisJson : [],
  }));

  return {
    students,
    teachers,
    attendance,
    results,
    fees,
    payments,
    announcements,
    calendar,
    settings,
    reportSnapshots,
    settingsAudit,
  };
}

export async function saveRecordToBackend(
  store: CollectionKey,
  record: AnyRecord,
  existingRecord?: AnyRecord,
): Promise<void> {
  const existingKey = existingRecord ? recordLookupKey(store, existingRecord) : null;
  const dbId = existingKey ? recordDbIds[store].get(existingKey) : undefined;
  const isUpdate = Boolean(dbId);

  switch (store) {
    case 'students': {
      const payload = {
        studentCode: String(record.id || '').trim() || undefined,
        fullName: String(record.name || '').trim(),
        className: String(record.class || '').trim(),
        guardianName: String(record.guardian || '').trim(),
        guardianPhone: String(record.phone || '').trim(),
        status: mapRecordStatusToBackend(record.status),
      };
      await apiFetch(isUpdate ? `/students/${dbId}` : '/students', {
        method: isUpdate ? 'PATCH' : 'POST',
        body: JSON.stringify(payload),
      });
      return;
    }

    case 'teachers': {
      const payload = {
        teacherCode: String(record.id || '').trim() || undefined,
        fullName: String(record.name || '').trim(),
        subject: String(record.subject || '').trim(),
        className: String(record.class || '').trim(),
        phone: String(record.phone || '').trim(),
        status: mapRecordStatusToBackend(record.status),
      };
      await apiFetch(isUpdate ? `/teachers/${dbId}` : '/teachers', {
        method: isUpdate ? 'PATCH' : 'POST',
        body: JSON.stringify(payload),
      });
      return;
    }

    case 'attendance': {
      const studentId = resolveStudentDbId(record);
      if (!isUpdate && !studentId) {
        throw new Error('Matching student not found in database. Create the student first.');
      }
      const payload = {
        ...(studentId ? { studentId } : {}),
        term: record.term ? String(record.term) : undefined,
        date: toIsoDate(String(record.date || '')),
        status: mapAttendanceStatusToBackend(record.status),
      };
      await apiFetch(isUpdate ? `/attendance/${dbId}` : '/attendance', {
        method: isUpdate ? 'PATCH' : 'POST',
        body: JSON.stringify(payload),
      });
      return;
    }

    case 'results': {
      const studentId = resolveStudentDbId(record);
      if (!isUpdate && !studentId) {
        throw new Error('Matching student not found in database. Create the student first.');
      }
      const payload = {
        ...(studentId ? { studentId } : {}),
        term: record.term ? String(record.term) : undefined,
        subject: String(record.subject || '').trim(),
        caScore: Number(record.ca ?? 0),
        examScore: Number(record.exam ?? 0),
      };
      await apiFetch(isUpdate ? `/results/${dbId}` : '/results', {
        method: isUpdate ? 'PATCH' : 'POST',
        body: JSON.stringify(payload),
      });
      return;
    }

    case 'fees': {
      const studentId = resolveStudentDbId(record);
      if (!isUpdate && !studentId) {
        throw new Error('Matching student not found in database. Enter an enrolled student name.');
      }
      const payload = {
        invoiceCode: String(record.id || '').trim() || undefined,
        ...(studentId ? { studentId } : {}),
        term: record.term ? String(record.term) : undefined,
        amountPesewas: Math.round(parseCurrency(record.amount) * 100),
        paidPesewas: Math.round(parseCurrency(record.paid) * 100),
        status: mapFeeStatusToBackend(record.status),
      };
      await apiFetch(isUpdate ? `/fees/${dbId}` : '/fees', {
        method: isUpdate ? 'PATCH' : 'POST',
        body: JSON.stringify(payload),
      });
      return;
    }

    case 'payments': {
      if (isUpdate) {
        await apiFetch(`/payments/${dbId}`, {
          method: 'PATCH',
          body: JSON.stringify({ status: mapPaymentStatusToBackend(record.status) }),
        });
        return;
      }
      const studentId = resolveStudentDbId(record);
      if (!studentId) {
        throw new Error('Matching student not found in database. Enter an enrolled student name.');
      }
      await apiFetch('/payments', {
        method: 'POST',
        body: JSON.stringify({
          receiptCode: String(record.id || '').trim() || undefined,
          studentId,
          term: record.term ? String(record.term) : undefined,
          method: mapPaymentMethodToBackend(record.method),
          amountPesewas: Math.max(1, Math.round(parseCurrency(record.amount) * 100)),
          paidAt: toIsoDate(String(record.date || '')),
          status: mapPaymentStatusToBackend(record.status),
        }),
      });
      return;
    }

    case 'announcements': {
      const payload = {
        code: String(record.id || '').trim() || undefined,
        title: String(record.name || '').trim(),
        audience: String(record.audience || 'All users').trim(),
        publishedAt: toIsoDate(String(record.date || '')),
        status: mapAnnouncementStatusToBackend(record.status),
      };
      await apiFetch(isUpdate ? `/announcements/${dbId}` : '/announcements', {
        method: isUpdate ? 'PATCH' : 'POST',
        body: JSON.stringify(payload),
      });
      return;
    }

    case 'calendar': {
      const payload = {
        code: String(record.id || '').trim() || undefined,
        title: String(record.name || '').trim(),
        eventDate: toIsoDate(String(record.date || '')),
        type: mapCalendarTypeToBackend(record.type),
        audience: String(record.audience || 'Whole school').trim(),
      };
      await apiFetch(isUpdate ? `/calendar/${dbId}` : '/calendar', {
        method: isUpdate ? 'PATCH' : 'POST',
        body: JSON.stringify(payload),
      });
      return;
    }
  }
}

export async function deleteRecordFromBackend(
  store: CollectionKey,
  record: AnyRecord,
): Promise<void> {
  if (store === 'payments') {
    throw new Error('Payments are immutable ledger entries; update their status instead of deleting.');
  }
  const key = recordLookupKey(store, record);
  const dbId = recordDbIds[store].get(key);
  if (!dbId) return;
  await apiFetch(`/${store}/${dbId}`, { method: 'DELETE' });
}

export async function saveSettingsToBackend(settings: SchoolSettings, section?: string): Promise<void> {
  await apiFetch('/settings', {
    method: 'PATCH',
    body: JSON.stringify({
      schoolName: settings.profile.schoolName,
      location: settings.profile.location,
      motto: settings.profile.motto,
      contactEmail: settings.profile.contactEmail,
      contactPhone: settings.profile.contactPhone,
      headmasterName: settings.profile.headmasterName,
      bursarName: settings.profile.bursarName,
      brandColor: settings.profile.brandColor,
      academicYear: settings.academic.academicYear,
      currentTerm: settings.academic.currentTerm,
      terms: settings.academic.terms,
      termStartDate: settings.academic.termStartDate,
      termEndDate: settings.academic.termEndDate,
      caWeight: settings.academic.caWeight,
      examWeight: settings.academic.examWeight,
      gradeAThreshold: settings.academic.thresholds.A,
      gradeBThreshold: settings.academic.thresholds.B,
      gradeCThreshold: settings.academic.thresholds.C,
      gradeDThreshold: settings.academic.thresholds.D,
      currencyCode: settings.finance.currencyCode,
      defaultTermFeePesewas: Math.round(settings.finance.defaultTermFee * 100),
      paymentGraceDays: settings.finance.paymentGraceDays,
      allowPartPayment: settings.finance.allowPartPayment,
      acceptedChannels: settings.finance.acceptedChannels.map(mapPaymentMethodToBackend),
      momoProvider: settings.finance.momoProvider,
      momoMerchantId: settings.finance.momoMerchantId,
      invoicePrefix: settings.finance.invoicePrefix,
      receiptPrefix: settings.finance.receiptPrefix,
      lateFeePenaltyPercent: settings.finance.lateFeePenaltyPercent,
      compactMode: settings.controls.compactMode,
      rowsPerPageDefault: settings.controls.rowsPerPageDefault,
      enableCsvExport: settings.controls.enableCsvExport,
      portalNotice: settings.controls.portalNotice,
      smsFeeReminders: settings.controls.smsFeeReminders,
      smsAttendanceAlerts: settings.controls.smsAttendanceAlerts,
      emailWeeklyDigest: settings.controls.emailWeeklyDigest,
      portalMaintenanceLock: settings.controls.portalMaintenanceLock,
      section,
    }),
  });
}

export async function saveSnapshotToBackend(snapshot: ReportSnapshot): Promise<void> {
  await apiFetch('/reports/snapshots', {
    method: 'POST',
    body: JSON.stringify({
      title: snapshot.title,
      tab: snapshot.tab,
      tabLabel: snapshot.tabLabel,
      summaryNote: snapshot.summaryNote,
      filterSummary: snapshot.filterSummary,
      rowCount: snapshot.rowCount,
      filters: snapshot.filters,
      kpis: snapshot.kpis,
    }),
  });
}

export async function deleteSnapshotFromBackend(snapshotId: string): Promise<void> {
  await apiFetch(`/reports/snapshots/${snapshotId}`, { method: 'DELETE' });
}
