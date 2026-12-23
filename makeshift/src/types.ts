export type Role =
  | 'Headmaster'
  | 'Teacher'
  | 'Student'
  | 'Parent / Guardian'
  | 'Bursar';

export type PortalPage =
  | 'Overview'
  | 'Academics'
  | 'Students'
  | 'Teachers'
  | 'Attendance'
  | 'Results'
  | 'Fees'
  | 'Payments'
  | 'Calendar'
  | 'Announcements'
  | 'Reports'
  | 'Users'
  | 'Settings'
  | 'My Classes'
  | 'My Profile'
  | 'My Children'
  | 'My Results'
  | 'My Attendance';

export type RecordConfigKey =
  | 'Students'
  | 'Teachers'
  | 'Attendance'
  | 'Results'
  | 'Fees'
  | 'Payments'
  | 'Announcements'
  | 'Calendar';

export type CollectionKey =
  | 'students'
  | 'teachers'
  | 'attendance'
  | 'results'
  | 'fees'
  | 'payments'
  | 'announcements'
  | 'calendar';

export type ReportTabId =
  | 'executive'
  | 'academic'
  | 'attendance'
  | 'finance'
  | 'payments';

export type SettingsTabId =
  | 'profile'
  | 'academic'
  | 'finance'
  | 'controls'
  | 'data';

export type PageSizeOption = 10 | 25 | 50 | 100;
export type CurrencyCode = 'GHS' | 'USD' | 'GBP' | 'EUR';
export type PaymentChannel = 'Mobile Money' | 'Bank Transfer' | 'Cash' | 'Card';
export type MomoProvider = 'MTN MoMo' | 'Telecel Cash' | 'AT Money';
export type GradeLetter = 'A' | 'B' | 'C' | 'D' | 'E';

export interface StudentRecord {
  id: string;
  name: string;
  class: string;
  guardian: string;
  phone: string;
  attendance: string;
  status: string;
  photoUrl?: string | null;
}

export interface TeacherRecord {
  id: string;
  name: string;
  subject: string;
  class: string;
  phone: string;
  status: string;
  photoUrl?: string | null;
}

export interface AttendanceRecord {
  id: string;
  name: string;
  class: string;
  term?: string;
  date: string;
  status: string;
}

export interface ResultRecord {
  id: string;
  name: string;
  class: string;
  term?: string;
  subject: string;
  ca: number;
  exam: number;
  total: number;
  grade: string;
}

export interface FeeRecord {
  id: string;
  name: string;
  class: string;
  term: string;
  amount: string;
  paid: string;
  balance: string;
  status: string;
}

export interface PaymentRecord {
  id: string;
  name: string;
  class?: string;
  term?: string;
  method: string;
  amount: string;
  date: string;
  status: string;
}

export interface AnnouncementRecord {
  id: string;
  name: string;
  date: string;
  audience: string;
  status: string;
}

export interface CalendarRecord {
  id: string;
  name: string;
  date: string;
  type: string;
  audience: string;
}

export interface CollectionRecordMap {
  students: StudentRecord;
  teachers: TeacherRecord;
  attendance: AttendanceRecord;
  results: ResultRecord;
  fees: FeeRecord;
  payments: PaymentRecord;
  announcements: AnnouncementRecord;
  calendar: CalendarRecord;
}

export type AnyRecord = CollectionRecordMap[CollectionKey] & Record<string, unknown>;

export interface ProfileSettings {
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
}

export interface GradeThresholds {
  A: number;
  B: number;
  C: number;
  D: number;
}

export interface AcademicSettings {
  academicYear: string;
  currentTerm: string;
  terms: string[];
  termStartDate: string;
  termEndDate: string;
  caWeight: number;
  examWeight: number;
  thresholds: GradeThresholds;
}

export interface FinanceSettings {
  currencyCode: CurrencyCode;
  defaultTermFee: number;
  paymentGraceDays: number;
  allowPartPayment: boolean;
  acceptedChannels: PaymentChannel[];
  momoProvider: MomoProvider;
  momoMerchantId: string;
  invoicePrefix: string;
  receiptPrefix: string;
  lateFeePenaltyPercent: number;
}

export interface ControlsSettings {
  compactMode: boolean;
  rowsPerPageDefault: PageSizeOption;
  enableCsvExport: boolean;
  portalNotice: string;
  smsFeeReminders: boolean;
  smsAttendanceAlerts: boolean;
  emailWeeklyDigest: boolean;
  portalMaintenanceLock: boolean;
}

export interface SchoolSettings {
  profile: ProfileSettings;
  academic: AcademicSettings;
  finance: FinanceSettings;
  controls: ControlsSettings;
}

export interface ReportKpi {
  label: string;
  value: string;
  note?: string;
}

export interface ReportSnapshotFilters {
  search: string;
  term: string;
  cls: string;
  status: string;
}

export interface ReportSnapshot {
  id: string;
  title: string;
  tab: ReportTabId | string;
  tabLabel: string;
  createdAt: string;
  createdByRole: string;
  summaryNote?: string;
  filterSummary: string;
  rowCount: number;
  filters: ReportSnapshotFilters;
  kpis: ReportKpi[];
}

export interface SettingsDiffItem {
  field: string;
  from: string;
  to: string;
}

export interface SettingsAuditEntry {
  id: string;
  timestamp: string;
  actor: string;
  role: string;
  section?: string;
  summary: string;
  changes: SettingsDiffItem[];
}

export interface EduPulseDb {
  students: StudentRecord[];
  teachers: TeacherRecord[];
  attendance: AttendanceRecord[];
  results: ResultRecord[];
  fees: FeeRecord[];
  payments: PaymentRecord[];
  announcements: AnnouncementRecord[];
  calendar: CalendarRecord[];
  settings: SchoolSettings;
  reportSnapshots: ReportSnapshot[];
  settingsAudit: SettingsAuditEntry[];
}

export type ToastTone = 'default' | 'success' | 'warning' | 'error';

export interface ToastState {
  message: string;
  tone: ToastTone;
}

export type StorageReadResult =
  | { ok: true; value: unknown; rawLength: number }
  | { ok: false; value: null; reason: string; rawLength?: number };

export type StorageWriteResult =
  | { ok: true; bytes: number }
  | { ok: false; reason: string; message?: string };

export interface ResultMetrics {
  ca: number;
  exam: number;
  total: number;
  grade: GradeLetter;
}
