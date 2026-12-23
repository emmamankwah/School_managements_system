import type {
  AnnouncementRecord,
  AttendanceRecord,
  CalendarRecord,
  CollectionKey,
  CurrencyCode,
  EduPulseDb,
  FeeRecord,
  GradeLetter,
  GradeThresholds,
  MomoProvider,
  PageSizeOption,
  PaymentChannel,
  PaymentRecord,
  PortalPage,
  RecordConfigKey,
  ReportSnapshot,
  ResultRecord,
  Role,
  SchoolSettings,
  SettingsAuditEntry,
  StudentRecord,
  TeacherRecord,
} from './types';

export const STORAGE_KEY = 'edupulse-react-demo-v1';

export const ROLES: readonly Role[] = [
  'Headmaster',
  'Teacher',
  'Student',
  'Parent / Guardian',
  'Bursar',
];

export const NAV_BY_ROLE: Record<Role, readonly PortalPage[]> = {
  Headmaster: [
    'Overview',
    'Academics',
    'Students',
    'Teachers',
    'Attendance',
    'Results',
    'Fees',
    'Payments',
    'Calendar',
    'Announcements',
    'Reports',
    'Users',
    'Settings',
  ],
  Teacher: [
    'Overview',
    'Academics',
    'My Classes',
    'Attendance',
    'Results',
    'Calendar',
    'Announcements',
  ],
  Student: [
    'Overview',
    'Academics',
    'My Profile',
    'My Results',
    'My Attendance',
    'Calendar',
    'Announcements',
  ],
  'Parent / Guardian': [
    'Overview',
    'Academics',
    'My Children',
    'My Results',
    'My Attendance',
    'Fees',
    'Payments',
    'Calendar',
    'Announcements',
  ],
  Bursar: [
    'Overview',
    'Fees',
    'Payments',
    'Students',
    'Announcements',
    'Reports',
  ],
};

export const RECORD_CONFIG: Record<RecordConfigKey, [CollectionKey, readonly string[]]> = {
  Students: ['students', ['id', 'name', 'class', 'guardian', 'phone', 'attendance', 'status']],
  Teachers: ['teachers', ['id', 'name', 'subject', 'class', 'phone', 'status']],
  Attendance: ['attendance', ['id', 'name', 'class', 'date', 'status']],
  Results: ['results', ['id', 'name', 'class', 'subject', 'ca', 'exam', 'total', 'grade']],
  Fees: ['fees', ['id', 'name', 'class', 'term', 'amount', 'paid', 'balance', 'status']],
  Payments: ['payments', ['id', 'name', 'method', 'amount', 'date', 'status']],
  Announcements: ['announcements', ['id', 'name', 'date', 'audience', 'status']],
  Calendar: ['calendar', ['id', 'name', 'date', 'type', 'audience']],
};

export const PAGE_ALIASES: Partial<Record<PortalPage, RecordConfigKey>> = {
  'My Classes': 'Students',
  'My Profile': 'Students',
  'My Children': 'Students',
  'My Results': 'Results',
  'My Attendance': 'Attendance',
};

export const PAGE_TO_SLUG: Record<PortalPage, string> = {
  Overview: 'overview',
  Academics: 'academics',
  Students: 'students',
  Teachers: 'teachers',
  Attendance: 'attendance',
  Results: 'results',
  Fees: 'fees',
  Payments: 'payments',
  Calendar: 'calendar',
  Announcements: 'announcements',
  Reports: 'reports',
  Users: 'users',
  Settings: 'settings',
  'My Classes': 'my-classes',
  'My Profile': 'my-profile',
  'My Children': 'my-children',
  'My Results': 'my-results',
  'My Attendance': 'my-attendance',
};

export const SLUG_TO_PAGE: Record<string, PortalPage> = Object.fromEntries(
  Object.entries(PAGE_TO_SLUG).map(([page, slug]) => [slug, page as PortalPage]),
);

export const ALLOWED_PAGE_SIZES: readonly PageSizeOption[] = [10, 25, 50, 100];
export const PAYMENT_CHANNELS: readonly PaymentChannel[] = [
  'Mobile Money',
  'Bank Transfer',
  'Cash',
  'Card',
];
export const MOMO_PROVIDERS: readonly MomoProvider[] = ['MTN MoMo', 'Telecel Cash', 'AT Money'];
export const CURRENCY_CODES: readonly CurrencyCode[] = ['GHS', 'USD', 'GBP', 'EUR'];

export interface BrandSwatch {
  name: string;
  hex: string;
}

export const BRAND_SWATCHES: readonly BrandSwatch[] = [
  { name: 'EduPulse Blue', hex: '#3177df' },
  { name: 'Royal Indigo', hex: '#4f46e5' },
  { name: 'Accra Teal', hex: '#0f766e' },
  { name: 'Kumasi Emerald', hex: '#14855c' },
  { name: 'Gold Coast Amber', hex: '#b45309' },
  { name: 'Heritage Navy', hex: '#1e3a8a' },
];

export const MAX_REPORT_SNAPSHOTS = 40;
export const MAX_SETTINGS_AUDIT = 50;

export const DEFAULT_SETTINGS: SchoolSettings = {
  profile: {
    schoolName: 'Adom Academy',
    location: 'Accra · Ghana',
    institutionCode: 'adom.edupulse.gh',
    motto: 'Excellence, Discipline & Service',
    contactEmail: 'hello@adom.edupulse.gh',
    contactPhone: '+233 30 255 0182',
    headmasterName: 'Dr. Ama Ofori',
    bursarName: 'Akosua Owusu',
    brandColor: '#3177df',
  },
  academic: {
    academicYear: '2026/27',
    currentTerm: 'Term 1',
    terms: ['Term 1', 'Term 2', 'Term 3'],
    termStartDate: '2026-09-07',
    termEndDate: '2026-12-18',
    caWeight: 40,
    examWeight: 60,
    thresholds: {
      A: 80,
      B: 70,
      C: 60,
      D: 50,
    },
  },
  finance: {
    currencyCode: 'GHS',
    defaultTermFee: 1250,
    paymentGraceDays: 14,
    allowPartPayment: true,
    acceptedChannels: ['Mobile Money', 'Bank Transfer', 'Cash', 'Card'],
    momoProvider: 'MTN MoMo',
    momoMerchantId: 'MOMO-ADOM-4410',
    invoicePrefix: 'INV',
    receiptPrefix: 'TXN',
    lateFeePenaltyPercent: 5,
  },
  controls: {
    compactMode: false,
    rowsPerPageDefault: 25,
    enableCsvExport: true,
    portalNotice: '',
    smsFeeReminders: true,
    smsAttendanceAlerts: true,
    emailWeeklyDigest: false,
    portalMaintenanceLock: false,
  },
};

export const SEED_DB: EduPulseDb = {
  students: [
    {
      id: 'EP-2024-001',
      name: 'Ama Serwaa Mensah',
      class: 'JHS 2',
      guardian: 'Kwame Mensah',
      phone: '024 555 0182',
      attendance: '96%',
      status: 'Active',
    },
    {
      id: 'EP-2024-002',
      name: 'Kofi Asante',
      class: 'JHS 2',
      guardian: 'Abena Asante',
      phone: '020 814 2093',
      attendance: '89%',
      status: 'Active',
    },
    {
      id: 'EP-2024-003',
      name: 'Abena Owusu',
      class: 'Primary 6',
      guardian: 'Daniel Owusu',
      phone: '055 720 4108',
      attendance: '98%',
      status: 'Active',
    },
    {
      id: 'EP-2024-004',
      name: 'Yaw Boateng',
      class: 'JHS 1',
      guardian: 'Grace Boateng',
      phone: '024 308 6612',
      attendance: '92%',
      status: 'Active',
    },
    {
      id: 'EP-2024-005',
      name: 'Akua Frimpong',
      class: 'JHS 3',
      guardian: 'Isaac Frimpong',
      phone: '050 912 4401',
      attendance: '95%',
      status: 'Active',
    },
    {
      id: 'EP-2024-006',
      name: 'Nana Kwesi Appiah',
      class: 'Primary 6',
      guardian: 'Beatrice Appiah',
      phone: '027 440 8821',
      attendance: '84%',
      status: 'Active',
    },
  ],
  teachers: [
    {
      id: 'T-018',
      name: 'Esi Addo',
      subject: 'Mathematics',
      class: 'JHS 2',
      phone: '024 621 0918',
      status: 'Active',
    },
    {
      id: 'T-021',
      name: 'Samuel Osei',
      subject: 'Integrated Science',
      class: 'JHS 1',
      phone: '020 405 7721',
      status: 'Active',
    },
    {
      id: 'T-024',
      name: 'Comfort Nkrumah',
      subject: 'English Language',
      class: 'JHS 3',
      phone: '055 119 3024',
      status: 'Active',
    },
    {
      id: 'T-027',
      name: 'Francis Tetteh',
      subject: 'Social Studies',
      class: 'Primary 6',
      phone: '024 881 5109',
      status: 'Active',
    },
  ],
  attendance: [
    {
      id: 'EP-2024-001',
      name: 'Ama Serwaa Mensah',
      class: 'JHS 2',
      term: 'Term 1',
      date: '2026-11-28',
      status: 'Present',
    },
    {
      id: 'EP-2024-002',
      name: 'Kofi Asante',
      class: 'JHS 2',
      term: 'Term 1',
      date: '2026-11-28',
      status: 'Late',
    },
    {
      id: 'EP-2024-003',
      name: 'Abena Owusu',
      class: 'Primary 6',
      term: 'Term 1',
      date: '2026-11-28',
      status: 'Present',
    },
    {
      id: 'EP-2024-004',
      name: 'Yaw Boateng',
      class: 'JHS 1',
      term: 'Term 1',
      date: '2026-11-28',
      status: 'Present',
    },
    {
      id: 'EP-2024-005',
      name: 'Akua Frimpong',
      class: 'JHS 3',
      term: 'Term 1',
      date: '2026-11-28',
      status: 'Present',
    },
    {
      id: 'EP-2024-006',
      name: 'Nana Kwesi Appiah',
      class: 'Primary 6',
      term: 'Term 1',
      date: '2026-11-28',
      status: 'Absent',
    },
  ],
  results: [
    {
      id: 'EP-2024-001',
      name: 'Ama Serwaa Mensah',
      class: 'JHS 2',
      term: 'Term 1',
      subject: 'Mathematics',
      ca: 34,
      exam: 52,
      total: 86,
      grade: 'A',
    },
    {
      id: 'EP-2024-002',
      name: 'Kofi Asante',
      class: 'JHS 2',
      term: 'Term 1',
      subject: 'Mathematics',
      ca: 28,
      exam: 44,
      total: 72,
      grade: 'B',
    },
    {
      id: 'EP-2024-001',
      name: 'Ama Serwaa Mensah',
      class: 'JHS 2',
      term: 'Term 1',
      subject: 'Integrated Science',
      ca: 36,
      exam: 49,
      total: 85,
      grade: 'A',
    },
    {
      id: 'EP-2024-003',
      name: 'Abena Owusu',
      class: 'Primary 6',
      term: 'Term 1',
      subject: 'English Language',
      ca: 32,
      exam: 46,
      total: 78,
      grade: 'B',
    },
    {
      id: 'EP-2024-004',
      name: 'Yaw Boateng',
      class: 'JHS 1',
      term: 'Term 1',
      subject: 'Integrated Science',
      ca: 25,
      exam: 39,
      total: 64,
      grade: 'C',
    },
    {
      id: 'EP-2024-005',
      name: 'Akua Frimpong',
      class: 'JHS 3',
      term: 'Term 1',
      subject: 'English Language',
      ca: 35,
      exam: 51,
      total: 86,
      grade: 'A',
    },
    {
      id: 'EP-2024-006',
      name: 'Nana Kwesi Appiah',
      class: 'Primary 6',
      term: 'Term 1',
      subject: 'Social Studies',
      ca: 21,
      exam: 33,
      total: 54,
      grade: 'D',
    },
    {
      id: 'EP-2024-002',
      name: 'Kofi Asante',
      class: 'JHS 2',
      term: 'Term 1',
      subject: 'Social Studies',
      ca: 18,
      exam: 26,
      total: 44,
      grade: 'E',
    },
  ],
  fees: [
    {
      id: 'INV-091',
      name: 'Ama Serwaa Mensah',
      class: 'JHS 2',
      term: 'Term 1',
      amount: 'GHS 1,250',
      paid: 'GHS 1,000',
      balance: 'GHS 250',
      status: 'Part-paid',
    },
    {
      id: 'INV-092',
      name: 'Kofi Asante',
      class: 'JHS 2',
      term: 'Term 1',
      amount: 'GHS 1,250',
      paid: 'GHS 1,250',
      balance: 'GHS 0',
      status: 'Paid',
    },
    {
      id: 'INV-093',
      name: 'Abena Owusu',
      class: 'Primary 6',
      term: 'Term 1',
      amount: 'GHS 1,100',
      paid: 'GHS 1,100',
      balance: 'GHS 0',
      status: 'Paid',
    },
    {
      id: 'INV-094',
      name: 'Yaw Boateng',
      class: 'JHS 1',
      term: 'Term 1',
      amount: 'GHS 1,200',
      paid: 'GHS 600',
      balance: 'GHS 600',
      status: 'Part-paid',
    },
    {
      id: 'INV-095',
      name: 'Akua Frimpong',
      class: 'JHS 3',
      term: 'Term 1',
      amount: 'GHS 1,350',
      paid: 'GHS 1,350',
      balance: 'GHS 0',
      status: 'Paid',
    },
    {
      id: 'INV-096',
      name: 'Nana Kwesi Appiah',
      class: 'Primary 6',
      term: 'Term 1',
      amount: 'GHS 1,100',
      paid: 'GHS 0',
      balance: 'GHS 1,100',
      status: 'Overdue',
    },
  ],
  payments: [
    {
      id: 'TXN-88241',
      name: 'Ama Serwaa Mensah',
      term: 'Term 1',
      method: 'Mobile Money',
      amount: 'GHS 500',
      date: '28 Nov 2026',
      status: 'Successful',
    },
    {
      id: 'TXN-88242',
      name: 'Kofi Asante',
      term: 'Term 1',
      method: 'Bank Transfer',
      amount: 'GHS 1,250',
      date: '26 Nov 2026',
      status: 'Successful',
    },
    {
      id: 'TXN-88243',
      name: 'Abena Owusu',
      term: 'Term 1',
      method: 'Mobile Money',
      amount: 'GHS 1,100',
      date: '24 Nov 2026',
      status: 'Successful',
    },
    {
      id: 'TXN-88244',
      name: 'Yaw Boateng',
      term: 'Term 1',
      method: 'Cash',
      amount: 'GHS 600',
      date: '22 Nov 2026',
      status: 'Successful',
    },
    {
      id: 'TXN-88245',
      name: 'Akua Frimpong',
      term: 'Term 1',
      method: 'Card',
      amount: 'GHS 1,350',
      date: '20 Nov 2026',
      status: 'Successful',
    },
    {
      id: 'TXN-88246',
      name: 'Ama Serwaa Mensah',
      term: 'Term 1',
      method: 'Mobile Money',
      amount: 'GHS 500',
      date: '14 Nov 2026',
      status: 'Pending',
    },
  ],
  announcements: [
    {
      id: 'AN-20',
      name: 'Term 1 examination timetable published',
      date: '26 Nov 2026',
      audience: 'Students & parents',
      status: 'Published',
    },
    {
      id: 'AN-21',
      name: 'Parent–Teacher Conference scheduled for Friday',
      date: '24 Nov 2026',
      audience: 'All guardians',
      status: 'Published',
    },
    {
      id: 'AN-22',
      name: 'Term 1 fee balance clearance reminder',
      date: '21 Nov 2026',
      audience: 'Parents & bursar office',
      status: 'Published',
    },
  ],
  calendar: [
    {
      id: 'EV-101',
      name: 'End of Term Examinations',
      date: '2026-12-07',
      type: 'Examination',
      audience: 'All students',
    },
    {
      id: 'EV-102',
      name: 'Parent–Teacher Conference',
      date: '2026-12-04',
      type: 'Meeting',
      audience: 'Parents & teachers',
    },
    {
      id: 'EV-103',
      name: 'Term 1 Closing & Report Distribution',
      date: '2026-12-18',
      type: 'Academic',
      audience: 'Whole school',
    },
  ],
  settings: DEFAULT_SETTINGS,
  reportSnapshots: [],
  settingsAudit: [
    {
      id: 'AUD-INIT',
      timestamp: '2026-11-28T08:00:00.000Z',
      actor: 'Dr. Ama Ofori',
      role: 'Headmaster',
      summary: 'Initialized default school configuration for 2026/27 Term 1',
      changes: [],
    },
  ],
};

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function cloneJson<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function sanitizeString(value: unknown, fallback: string, maxLen = 200, minLen = 1): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  if (trimmed.length < minLen) return fallback;
  return trimmed.slice(0, maxLen);
}

function sanitizeOptionalString(value: unknown, fallback = '', maxLen = 200): string {
  if (value === null || value === undefined) return fallback;
  if (typeof value !== 'string') {
    if (typeof value === 'number' || typeof value === 'boolean') {
      return String(value).slice(0, maxLen);
    }
    return fallback;
  }
  return value.slice(0, maxLen);
}

function sanitizeFiniteNumber(
  value: unknown,
  fallback: number,
  min = -Infinity,
  max = Infinity,
): number {
  if (value === '' || value === null || value === undefined || typeof value === 'boolean') {
    return fallback;
  }
  const num = Number(value);
  if (!Number.isFinite(num) || num < min || num > max) return fallback;
  return num;
}

function hasReadableWhiteContrast(hex: string): boolean {
  if (!/^#[0-9a-fA-F]{6}$/.test(hex.trim())) return false;
  const clean = hex.trim().slice(1);
  const channels = [0, 2, 4].map((offset) => {
    const s = parseInt(clean.slice(offset, offset + 2), 16) / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  const lum = 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
  return 1.05 / (lum + 0.05) >= 4.2;
}

function cleanNonNegativeCurrency(val: unknown): number {
  if (val === null || val === undefined || val === '' || typeof val === 'boolean') return 0;
  if (typeof val === 'number') return Number.isFinite(val) ? Math.max(0, val) : 0;
  const cleaned = String(val)
    .replace(/ghs|ghc|gh₵|usd|gbp|eur|[₵$€£,\s]/gi, '')
    .trim();
  if (!cleaned) return 0;
  const num = Number(cleaned);
  return Number.isFinite(num) ? Math.max(0, num) : 0;
}

function formatCleanCurrency(num: number, currencyCode = 'GHS'): string {
  const safeVal = Number.isFinite(num) ? Math.max(0, num) : 0;
  const formatted = safeVal.toLocaleString('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
  return `${currencyCode} ${formatted}`;
}

function cleanPercentValue(val: unknown): number {
  if (val === null || val === undefined || val === '' || typeof val === 'boolean') return 0;
  const num = typeof val === 'number' ? val : Number(String(val).replace(/[%\s,]/g, '').trim());
  if (!Number.isFinite(num)) return 0;
  return Math.min(100, Math.max(0, Math.round(num * 10) / 10));
}

function computeGradeInternal(total: number, thresholds: GradeThresholds): GradeLetter {
  const score = Number.isFinite(total) ? total : 0;
  if (score >= thresholds.A) return 'A';
  if (score >= thresholds.B) return 'B';
  if (score >= thresholds.C) return 'C';
  if (score >= thresholds.D) return 'D';
  return 'E';
}

export function sanitizeSettings(rawSettings: unknown): SchoolSettings {
  const defaults = cloneJson(DEFAULT_SETTINGS);
  if (!isPlainObject(rawSettings)) return defaults;

  const rawProfile = isPlainObject(rawSettings.profile) ? rawSettings.profile : {};
  const rawAcademic = isPlainObject(rawSettings.academic) ? rawSettings.academic : {};
  const rawFinance = isPlainObject(rawSettings.finance) ? rawSettings.finance : {};
  const rawControls = isPlainObject(rawSettings.controls) ? rawSettings.controls : {};

  // Profile
  const rawColor = typeof rawProfile.brandColor === 'string' ? rawProfile.brandColor.trim() : '';
  const brandColor = hasReadableWhiteContrast(rawColor) ? rawColor : defaults.profile.brandColor;

  const rawCode =
    typeof rawProfile.institutionCode === 'string' ? rawProfile.institutionCode.trim() : '';
  const institutionCode = /^[a-z0-9][a-z0-9.-]{2,58}$/i.test(rawCode)
    ? rawCode
    : defaults.profile.institutionCode;

  const rawEmail =
    typeof rawProfile.contactEmail === 'string' ? rawProfile.contactEmail.trim() : '';
  const contactEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)
    ? rawEmail.slice(0, 100)
    : defaults.profile.contactEmail;

  const rawPhone =
    typeof rawProfile.contactPhone === 'string' ? rawProfile.contactPhone.trim() : '';
  const contactPhone =
    rawPhone.length >= 7 && rawPhone.length <= 25 ? rawPhone : defaults.profile.contactPhone;

  const profile = {
    schoolName: sanitizeString(rawProfile.schoolName, defaults.profile.schoolName, 80, 2),
    location: sanitizeString(rawProfile.location, defaults.profile.location, 80, 2),
    institutionCode,
    motto: sanitizeOptionalString(rawProfile.motto, defaults.profile.motto, 120),
    contactEmail,
    contactPhone,
    headmasterName: sanitizeString(
      rawProfile.headmasterName,
      defaults.profile.headmasterName,
      80,
      2,
    ),
    bursarName: sanitizeString(rawProfile.bursarName, defaults.profile.bursarName, 80, 2),
    brandColor,
  };

  // Academic (self-heal weights and thresholds)
  const rawTerms = Array.isArray(rawAcademic.terms)
    ? rawAcademic.terms.filter((t): t is string => typeof t === 'string' && Boolean(t.trim())).map((t) => t.trim())
    : [];
  const terms = rawTerms.length > 0 ? Array.from(new Set(rawTerms)) : defaults.academic.terms;

  const currentTerm =
    typeof rawAcademic.currentTerm === 'string' && terms.includes(rawAcademic.currentTerm.trim())
      ? rawAcademic.currentTerm.trim()
      : terms[0];

  let caWeight = sanitizeFiniteNumber(rawAcademic.caWeight, defaults.academic.caWeight, 0, 100);
  let examWeight = sanitizeFiniteNumber(rawAcademic.examWeight, defaults.academic.examWeight, 0, 100);
  if (Math.round((caWeight + examWeight) * 100) / 100 !== 100) {
    caWeight = defaults.academic.caWeight;
    examWeight = defaults.academic.examWeight;
  }

  const rawThresholds = isPlainObject(rawAcademic.thresholds) ? rawAcademic.thresholds : {};
  const tA = sanitizeFiniteNumber(rawThresholds.A, defaults.academic.thresholds.A, 1, 99);
  const tB = sanitizeFiniteNumber(rawThresholds.B, defaults.academic.thresholds.B, 1, 98);
  const tC = sanitizeFiniteNumber(rawThresholds.C, defaults.academic.thresholds.C, 1, 97);
  const tD = sanitizeFiniteNumber(rawThresholds.D, defaults.academic.thresholds.D, 1, 96);

  const thresholdsValid = 100 > tA && tA > tB && tB > tC && tC > tD && tD > 0;
  const thresholds: GradeThresholds = thresholdsValid
    ? { A: tA, B: tB, C: tC, D: tD }
    : cloneJson(defaults.academic.thresholds);

  const termStartDate =
    typeof rawAcademic.termStartDate === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(rawAcademic.termStartDate)
      ? rawAcademic.termStartDate
      : defaults.academic.termStartDate;
  const termEndDate =
    typeof rawAcademic.termEndDate === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(rawAcademic.termEndDate) &&
    rawAcademic.termEndDate >= termStartDate
      ? rawAcademic.termEndDate
      : defaults.academic.termEndDate >= termStartDate
        ? defaults.academic.termEndDate
        : termStartDate;

  const academic = {
    academicYear: sanitizeString(rawAcademic.academicYear, defaults.academic.academicYear, 20, 4),
    currentTerm,
    terms,
    termStartDate,
    termEndDate,
    caWeight,
    examWeight,
    thresholds,
  };

  // Finance (canonical channel order + enum allowlists)
  const rawChannelSet = new Set(
    Array.isArray(rawFinance.acceptedChannels)
      ? rawFinance.acceptedChannels
          .filter((c): c is string => typeof c === 'string')
          .map((c) => c.trim())
      : [],
  );
  const canonicalChannels = PAYMENT_CHANNELS.filter((c) => rawChannelSet.has(c));
  const acceptedChannels: PaymentChannel[] =
    canonicalChannels.length > 0 ? [...canonicalChannels] : [...defaults.finance.acceptedChannels];

  const rawCurrency =
    typeof rawFinance.currencyCode === 'string' ? rawFinance.currencyCode.trim().toUpperCase() : '';
  const currencyCode: CurrencyCode = CURRENCY_CODES.includes(rawCurrency as CurrencyCode)
    ? (rawCurrency as CurrencyCode)
    : defaults.finance.currencyCode;

  const rawProvider =
    typeof rawFinance.momoProvider === 'string' ? rawFinance.momoProvider.trim() : '';
  const momoProvider: MomoProvider = MOMO_PROVIDERS.includes(rawProvider as MomoProvider)
    ? (rawProvider as MomoProvider)
    : defaults.finance.momoProvider;

  const rawMerchantId = sanitizeOptionalString(rawFinance.momoMerchantId, '', 40).trim();
  const momoMerchantId =
    acceptedChannels.includes('Mobile Money') && !rawMerchantId
      ? defaults.finance.momoMerchantId
      : rawMerchantId;

  const invoicePrefix =
    typeof rawFinance.invoicePrefix === 'string' &&
    /^[A-Z0-9]{2,8}$/.test(rawFinance.invoicePrefix.trim())
      ? rawFinance.invoicePrefix.trim()
      : defaults.finance.invoicePrefix;

  const receiptPrefix =
    typeof rawFinance.receiptPrefix === 'string' &&
    /^[A-Z0-9]{2,8}$/.test(rawFinance.receiptPrefix.trim())
      ? rawFinance.receiptPrefix.trim()
      : defaults.finance.receiptPrefix;

  const finance = {
    currencyCode,
    defaultTermFee: sanitizeFiniteNumber(
      rawFinance.defaultTermFee,
      defaults.finance.defaultTermFee,
      0,
      10000000,
    ),
    paymentGraceDays: Math.round(
      sanitizeFiniteNumber(rawFinance.paymentGraceDays, defaults.finance.paymentGraceDays, 0, 180),
    ),
    allowPartPayment:
      typeof rawFinance.allowPartPayment === 'boolean'
        ? rawFinance.allowPartPayment
        : defaults.finance.allowPartPayment,
    acceptedChannels,
    momoProvider,
    momoMerchantId,
    invoicePrefix,
    receiptPrefix,
    lateFeePenaltyPercent: sanitizeFiniteNumber(
      rawFinance.lateFeePenaltyPercent,
      defaults.finance.lateFeePenaltyPercent,
      0,
      50,
    ),
  };

  // Controls
  const rawRowsPerPage = Number(rawControls.rowsPerPageDefault) as PageSizeOption;
  const rowsPerPageDefault: PageSizeOption = ALLOWED_PAGE_SIZES.includes(rawRowsPerPage)
    ? rawRowsPerPage
    : defaults.controls.rowsPerPageDefault;

  const controls = {
    compactMode:
      typeof rawControls.compactMode === 'boolean'
        ? rawControls.compactMode
        : defaults.controls.compactMode,
    rowsPerPageDefault,
    enableCsvExport:
      typeof rawControls.enableCsvExport === 'boolean'
        ? rawControls.enableCsvExport
        : defaults.controls.enableCsvExport,
    portalNotice: sanitizeOptionalString(rawControls.portalNotice, defaults.controls.portalNotice, 160),
    smsFeeReminders:
      typeof rawControls.smsFeeReminders === 'boolean'
        ? rawControls.smsFeeReminders
        : defaults.controls.smsFeeReminders,
    smsAttendanceAlerts:
      typeof rawControls.smsAttendanceAlerts === 'boolean'
        ? rawControls.smsAttendanceAlerts
        : defaults.controls.smsAttendanceAlerts,
    emailWeeklyDigest:
      typeof rawControls.emailWeeklyDigest === 'boolean'
        ? rawControls.emailWeeklyDigest
        : defaults.controls.emailWeeklyDigest,
    portalMaintenanceLock:
      typeof rawControls.portalMaintenanceLock === 'boolean'
        ? rawControls.portalMaintenanceLock
        : defaults.controls.portalMaintenanceLock,
  };

  return { profile, academic, finance, controls };
}

function sanitizeStudent(rawRow: Record<string, unknown>, index: number): StudentRecord {
  const id = sanitizeString(
    typeof rawRow.id === 'number' ? String(rawRow.id) : rawRow.id,
    `STU-${index + 1}`,
    40,
  );
  const pct = cleanPercentValue(rawRow.attendance);
  return {
    id,
    name: sanitizeString(rawRow.name, 'Unnamed record', 120),
    class: sanitizeString(rawRow.class, 'Unassigned', 40),
    guardian: sanitizeOptionalString(rawRow.guardian, '—', 80),
    phone: sanitizeOptionalString(rawRow.phone, '—', 30),
    attendance: `${pct}%`,
    status: sanitizeString(rawRow.status, 'Active', 30),
  };
}

function sanitizeTeacher(rawRow: Record<string, unknown>, index: number): TeacherRecord {
  const id = sanitizeString(
    typeof rawRow.id === 'number' ? String(rawRow.id) : rawRow.id,
    `TEA-${index + 1}`,
    40,
  );
  return {
    id,
    name: sanitizeString(rawRow.name, 'Unnamed record', 120),
    subject: sanitizeString(rawRow.subject, 'General', 60),
    class: sanitizeString(rawRow.class, 'Unassigned', 40),
    phone: sanitizeOptionalString(rawRow.phone, '—', 30),
    status: sanitizeString(rawRow.status, 'Active', 30),
  };
}

function sanitizeAttendance(
  rawRow: Record<string, unknown>,
  settings: SchoolSettings,
  index: number,
): AttendanceRecord {
  const id = sanitizeString(
    typeof rawRow.id === 'number' ? String(rawRow.id) : rawRow.id,
    `ATT-${index + 1}`,
    40,
  );
  return {
    id,
    name: sanitizeString(rawRow.name, 'Unnamed record', 120),
    class: sanitizeString(rawRow.class, 'Unassigned', 40),
    term: sanitizeString(rawRow.term, settings.academic.terms[0] || 'Term 1', 30),
    date: sanitizeOptionalString(rawRow.date, '—', 30),
    status: sanitizeString(rawRow.status, 'Present', 30),
  };
}

function sanitizeResult(
  rawRow: Record<string, unknown>,
  settings: SchoolSettings,
  index: number,
): ResultRecord {
  const id = sanitizeString(
    typeof rawRow.id === 'number' ? String(rawRow.id) : rawRow.id,
    `RES-${index + 1}`,
    40,
  );
  const ca = sanitizeFiniteNumber(rawRow.ca, 0, 0, settings.academic.caWeight);
  const exam = sanitizeFiniteNumber(rawRow.exam, 0, 0, settings.academic.examWeight);
  const total = Math.round((ca + exam) * 10) / 10;
  const grade = computeGradeInternal(total, settings.academic.thresholds);
  return {
    id,
    name: sanitizeString(rawRow.name, 'Unnamed record', 120),
    class: sanitizeString(rawRow.class, 'Unassigned', 40),
    term: sanitizeString(rawRow.term, settings.academic.terms[0] || 'Term 1', 30),
    subject: sanitizeString(rawRow.subject, 'General', 60),
    ca,
    exam,
    total,
    grade,
  };
}

function sanitizeFee(
  rawRow: Record<string, unknown>,
  settings: SchoolSettings,
  index: number,
): FeeRecord {
  const id = sanitizeString(
    typeof rawRow.id === 'number' ? String(rawRow.id) : rawRow.id,
    `FEE-${index + 1}`,
    40,
  );
  const currencyCode = settings.finance.currencyCode || 'GHS';
  const amt = cleanNonNegativeCurrency(rawRow.amount);
  const paid = cleanNonNegativeCurrency(rawRow.paid);
  const bal = Math.max(0, Math.round((amt - paid) * 100) / 100);
  const rawStatus = sanitizeString(rawRow.status, '', 30);
  const derivedStatus = amt > 0 && bal === 0 ? 'Paid' : paid > 0 ? 'Part-paid' : 'Overdue';
  const status = /^(paid|part-paid|overdue)$/i.test(rawStatus) ? rawStatus : derivedStatus;
  return {
    id,
    name: sanitizeString(rawRow.name, 'Unnamed record', 120),
    class: sanitizeString(rawRow.class, 'Unassigned', 40),
    term: sanitizeString(rawRow.term, settings.academic.terms[0] || 'Term 1', 30),
    amount: formatCleanCurrency(amt, currencyCode),
    paid: formatCleanCurrency(paid, currencyCode),
    balance: formatCleanCurrency(bal, currencyCode),
    status,
  };
}

function sanitizePayment(
  rawRow: Record<string, unknown>,
  settings: SchoolSettings,
  index: number,
): PaymentRecord {
  const id = sanitizeString(
    typeof rawRow.id === 'number' ? String(rawRow.id) : rawRow.id,
    `PAY-${index + 1}`,
    40,
  );
  const currencyCode = settings.finance.currencyCode || 'GHS';
  const amt = cleanNonNegativeCurrency(rawRow.amount);
  const cleanClass =
    typeof rawRow.class === 'string' && rawRow.class.trim()
      ? rawRow.class.trim().slice(0, 40)
      : undefined;
  const record: PaymentRecord = {
    id,
    name: sanitizeString(rawRow.name, 'Unnamed record', 120),
    term: sanitizeString(rawRow.term, settings.academic.terms[0] || 'Term 1', 30),
    method: sanitizeString(rawRow.method, 'Mobile Money', 40),
    amount: formatCleanCurrency(amt, currencyCode),
    date: sanitizeOptionalString(rawRow.date, '—', 30),
    status: sanitizeString(rawRow.status, 'Successful', 30),
  };
  if (cleanClass) record.class = cleanClass;
  return record;
}

function sanitizeAnnouncement(rawRow: Record<string, unknown>, index: number): AnnouncementRecord {
  const id = sanitizeString(
    typeof rawRow.id === 'number' ? String(rawRow.id) : rawRow.id,
    `ANN-${index + 1}`,
    40,
  );
  return {
    id,
    name: sanitizeString(rawRow.name, 'Unnamed record', 120),
    date: sanitizeOptionalString(rawRow.date, '—', 30),
    audience: sanitizeString(rawRow.audience, 'Whole school', 60),
    status: sanitizeString(rawRow.status, 'Published', 30),
  };
}

function sanitizeCalendar(rawRow: Record<string, unknown>, index: number): CalendarRecord {
  const id = sanitizeString(
    typeof rawRow.id === 'number' ? String(rawRow.id) : rawRow.id,
    `CAL-${index + 1}`,
    40,
  );
  return {
    id,
    name: sanitizeString(rawRow.name, 'Unnamed record', 120),
    date: sanitizeOptionalString(rawRow.date, '—', 30),
    type: sanitizeString(rawRow.type, 'Academic', 40),
    audience: sanitizeString(rawRow.audience, 'All students', 60),
  };
}

function sanitizeSnapshot(rawSnap: Record<string, unknown>, index: number): ReportSnapshot {
  const rawFilters = isPlainObject(rawSnap.filters) ? rawSnap.filters : {};
  const rawKpis = Array.isArray(rawSnap.kpis) ? rawSnap.kpis : [];
  const kpis = rawKpis
    .filter((k): k is Record<string, unknown> => isPlainObject(k))
    .slice(0, 6)
    .map((k) => ({
      label: sanitizeOptionalString(k.label, 'Metric', 60),
      value: sanitizeOptionalString(k.value, '—', 60),
      note: sanitizeOptionalString(k.note, '', 80),
    }));

  return {
    id: sanitizeString(rawSnap.id, `SNAP-${index + 1}`, 40),
    title: sanitizeString(rawSnap.title, 'Saved Report Snapshot', 120),
    tab: sanitizeString(rawSnap.tab, 'executive', 30),
    tabLabel: sanitizeString(rawSnap.tabLabel, 'Report', 40),
    createdAt: sanitizeOptionalString(rawSnap.createdAt, new Date().toISOString(), 40),
    createdByRole: sanitizeString(rawSnap.createdByRole, 'Headmaster', 40),
    summaryNote: sanitizeOptionalString(rawSnap.summaryNote, '', 160),
    filterSummary: sanitizeOptionalString(rawSnap.filterSummary, 'Default filters', 200),
    rowCount: Math.max(0, Math.round(sanitizeFiniteNumber(rawSnap.rowCount, 0, 0, 10000000))),
    filters: {
      search: sanitizeOptionalString(rawFilters.search, '', 100),
      term: sanitizeString(rawFilters.term, 'All', 40),
      cls: sanitizeString(rawFilters.cls, 'All', 40),
      status: sanitizeString(rawFilters.status, 'All', 40),
    },
    kpis,
  };
}

function sanitizeAuditEntry(rawEntry: Record<string, unknown>, index: number): SettingsAuditEntry {
  const rawChanges = Array.isArray(rawEntry.changes) ? rawEntry.changes : [];
  const changes = rawChanges
    .filter((c): c is Record<string, unknown> => isPlainObject(c))
    .slice(0, 50)
    .map((c) => ({
      field: sanitizeOptionalString(c.field, 'Setting', 80),
      from: sanitizeOptionalString(c.from, 'Empty', 120),
      to: sanitizeOptionalString(c.to, 'Empty', 120),
    }));

  return {
    id: sanitizeString(rawEntry.id, `AUD-${index + 1}`, 40),
    timestamp: sanitizeOptionalString(rawEntry.timestamp, new Date().toISOString(), 40),
    actor: sanitizeString(rawEntry.actor, 'Headmaster', 80),
    role: sanitizeString(rawEntry.role, 'Headmaster', 40),
    section: sanitizeOptionalString(rawEntry.section, '', 40),
    summary: sanitizeString(rawEntry.summary, 'Updated settings', 160),
    changes,
  };
}

export function createSeedDb(): EduPulseDb {
  return cloneJson(SEED_DB);
}

export function hydrateDb(raw: unknown): EduPulseDb {
  const seed = createSeedDb();
  let parsed: unknown = raw;

  if (typeof raw === 'string') {
    try {
      parsed = JSON.parse(raw);
    } catch {
      return seed;
    }
  }

  if (!isPlainObject(parsed)) {
    return seed;
  }

  const settings = sanitizeSettings(parsed.settings);

  const students = Array.isArray(parsed.students)
    ? parsed.students
        .filter((item): item is Record<string, unknown> => isPlainObject(item))
        .map((item, idx) => sanitizeStudent(item, idx))
    : seed.students;

  const teachers = Array.isArray(parsed.teachers)
    ? parsed.teachers
        .filter((item): item is Record<string, unknown> => isPlainObject(item))
        .map((item, idx) => sanitizeTeacher(item, idx))
    : seed.teachers;

  const attendance = Array.isArray(parsed.attendance)
    ? parsed.attendance
        .filter((item): item is Record<string, unknown> => isPlainObject(item))
        .map((item, idx) => sanitizeAttendance(item, settings, idx))
    : seed.attendance;

  const results = Array.isArray(parsed.results)
    ? parsed.results
        .filter((item): item is Record<string, unknown> => isPlainObject(item))
        .map((item, idx) => sanitizeResult(item, settings, idx))
    : seed.results;

  const fees = Array.isArray(parsed.fees)
    ? parsed.fees
        .filter((item): item is Record<string, unknown> => isPlainObject(item))
        .map((item, idx) => sanitizeFee(item, settings, idx))
    : seed.fees;

  const payments = Array.isArray(parsed.payments)
    ? parsed.payments
        .filter((item): item is Record<string, unknown> => isPlainObject(item))
        .map((item, idx) => sanitizePayment(item, settings, idx))
    : seed.payments;

  const announcements = Array.isArray(parsed.announcements)
    ? parsed.announcements
        .filter((item): item is Record<string, unknown> => isPlainObject(item))
        .map((item, idx) => sanitizeAnnouncement(item, idx))
    : seed.announcements;

  const calendar = Array.isArray(parsed.calendar)
    ? parsed.calendar
        .filter((item): item is Record<string, unknown> => isPlainObject(item))
        .map((item, idx) => sanitizeCalendar(item, idx))
    : seed.calendar;

  const reportSnapshots = Array.isArray(parsed.reportSnapshots)
    ? parsed.reportSnapshots
        .filter((item): item is Record<string, unknown> => isPlainObject(item))
        .slice(0, MAX_REPORT_SNAPSHOTS)
        .map((item, idx) => sanitizeSnapshot(item, idx))
    : [];

  const settingsAudit = Array.isArray(parsed.settingsAudit)
    ? parsed.settingsAudit
        .filter((item): item is Record<string, unknown> => isPlainObject(item))
        .slice(0, MAX_SETTINGS_AUDIT)
        .map((item, idx) => sanitizeAuditEntry(item, idx))
    : seed.settingsAudit;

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
