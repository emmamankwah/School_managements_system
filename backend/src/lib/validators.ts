import {
  AnnouncementStatus,
  AssignmentStatus,
  AttendanceStatus,
  CalendarEventType,
  DayOfWeek,
  FeeStatus,
  OtpPurpose,
  PaymentMethod,
  PaymentStatus,
  RecordStatus,
  Role,
  SchoolStatus,
} from '@prisma/client';
import { z } from 'zod';

const INSTITUTION_CODE_REGEX = /^[a-z0-9][a-z0-9.-]{2,60}[a-z0-9]$/i;

export const loginSchema = z.object({
  institutionCode: z.string().trim().min(1),
  email: z.string().trim().email(),
  password: z.string().min(6),
});

export const registerSchoolSchema = z.object({
  schoolName: z.string().trim().min(2, 'School name must be at least 2 characters.').max(120),
  institutionCode: z
    .string()
    .trim()
    .regex(
      INSTITUTION_CODE_REGEX,
      'Institution code must be 4–62 characters using letters, numbers, dots, or hyphens.',
    ),
  location: z.string().trim().min(2, 'Location is required.').max(120),
  motto: z.string().trim().max(180).optional(),
  contactPhone: z.string().trim().min(6, 'Contact phone is required.').max(40),
  headmasterName: z.string().trim().min(2, 'Headmaster name is required.').max(120),
  bursarName: z.string().trim().max(120).optional(),
  brandColor: z
    .string()
    .trim()
    .regex(/^#[0-9a-fA-F]{6}$/, 'brandColor must be a 6-digit hex color.')
    .optional(),
  email: z.string().trim().email('Valid administrator email is required.'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters long.')
    .max(128, 'Password must be at most 128 characters long.'),
});

export const createUserSchema = z.object({
  email: z.string().trim().email('Valid email address is required.'),
  fullName: z.string().trim().min(2, 'Full name is required.').max(120),
  phone: z.string().trim().max(40).optional().nullable(),
  role: z.nativeEnum(Role),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters long.')
    .max(128, 'Password must be at most 128 characters long.'),
  isActive: z.boolean().optional(),
  studentId: z.string().trim().min(1).optional().nullable(),
  teacherId: z.string().trim().min(1).optional().nullable(),
  guardianStudentIds: z.array(z.string().trim().min(1)).optional(),
});

export const updateUserSchema = z.object({
  fullName: z.string().trim().min(2).max(120).optional(),
  phone: z.string().trim().max(40).optional().nullable(),
  role: z.nativeEnum(Role).optional(),
  isActive: z.boolean().optional(),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters long.')
    .max(128, 'Password must be at most 128 characters long.')
    .optional(),
  studentId: z.string().trim().min(1).optional().nullable(),
  teacherId: z.string().trim().min(1).optional().nullable(),
  guardianStudentIds: z.array(z.string().trim().min(1)).optional(),
});

export const refreshSchema = z.object({
  refreshToken: z.string().min(1).optional(),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(6),
  newPassword: z
    .string()
    .min(8, 'Password must be at least 8 characters long.')
    .max(128, 'Password must be at most 128 characters long.'),
});

export const forgotPasswordSchema = z.object({
  institutionCode: z.string().trim().min(1, 'Institution code is required.'),
  email: z.string().trim().email('Valid email address is required.'),
});

export const resetPasswordSchema = z.object({
  token: z.string().trim().min(32, 'Invalid or incomplete reset token.').max(256),
  newPassword: z
    .string()
    .min(8, 'Password must be at least 8 characters long.')
    .max(128, 'Password must be at most 128 characters long.'),
});

export const requestOtpSchema = z.object({
  institutionCode: z.string().trim().min(1, 'Institution code is required.'),
  email: z.string().trim().email('Valid email address is required.'),
  purpose: z.nativeEnum(OtpPurpose).optional().default(OtpPurpose.LOGIN),
});

export const verifyOtpSchema = z.object({
  institutionCode: z.string().trim().min(1, 'Institution code is required.'),
  email: z.string().trim().email('Valid email address is required.'),
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'Verification code must be a 6-digit number.'),
  purpose: z.nativeEnum(OtpPurpose).optional().default(OtpPurpose.LOGIN),
});

export const adminCreateSchoolSchema = registerSchoolSchema.extend({
  status: z.nativeEnum(SchoolStatus).optional().default(SchoolStatus.ACTIVE),
});

export const adminUpdateSchoolSchema = z.object({
  schoolName: z.string().trim().min(2).max(120).optional(),
  location: z.string().trim().min(2).max(120).optional(),
  contactEmail: z.string().trim().email().optional(),
  contactPhone: z.string().trim().min(6).max(40).optional(),
  headmasterName: z.string().trim().min(2).max(120).optional(),
  bursarName: z.string().trim().min(2).max(120).optional(),
  brandColor: z
    .string()
    .trim()
    .regex(/^#[0-9a-fA-F]{6}$/, 'brandColor must be a 6-digit hex color.')
    .optional(),
  status: z.nativeEnum(SchoolStatus).optional(),
  suspendedReason: z.string().trim().max(240).optional().nullable(),
});

export const adminUpdateUserSchema = z.object({
  fullName: z.string().trim().min(2).max(120).optional(),
  phone: z.string().trim().max(40).optional().nullable(),
  role: z.nativeEnum(Role).optional(),
  isActive: z.boolean().optional(),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters long.')
    .max(128, 'Password must be at most 128 characters long.')
    .optional(),
});

export const createStudentSchema = z.object({
  studentCode: z.string().trim().min(1).optional(),
  fullName: z.string().trim().min(1),
  className: z.string().trim().min(1),
  guardianName: z.string().trim().min(1),
  guardianPhone: z.string().trim().min(1),
  status: z.nativeEnum(RecordStatus).optional(),
});
export const updateStudentSchema = createStudentSchema.partial();

export const createTeacherSchema = z.object({
  teacherCode: z.string().trim().min(1).optional(),
  fullName: z.string().trim().min(1),
  subject: z.string().trim().min(1),
  className: z.string().trim().min(1),
  phone: z.string().trim().min(1),
  status: z.nativeEnum(RecordStatus).optional(),
});
export const updateTeacherSchema = createTeacherSchema.partial();

export const createAttendanceSchema = z.object({
  studentId: z.string().trim().min(1),
  term: z.string().trim().min(1).optional(),
  date: z.string().refine((val) => !Number.isNaN(Date.parse(val)), 'Invalid date string'),
  status: z.nativeEnum(AttendanceStatus),
});
export const updateAttendanceSchema = createAttendanceSchema.partial();

export const createResultSchema = z.object({
  studentId: z.string().trim().min(1),
  term: z.string().trim().min(1).optional(),
  subject: z.string().trim().min(1),
  caScore: z.number().min(0).max(100),
  examScore: z.number().min(0).max(100),
});
export const updateResultSchema = createResultSchema.partial();

export const createFeeSchema = z.object({
  invoiceCode: z.string().trim().min(1).optional(),
  studentId: z.string().trim().min(1),
  term: z.string().trim().min(1).optional(),
  amountPesewas: z.number().int().min(0),
  paidPesewas: z.number().int().min(0).optional(),
  dueDate: z
    .string()
    .refine((val) => !Number.isNaN(Date.parse(val)), 'Invalid dueDate')
    .optional(),
  status: z.nativeEnum(FeeStatus).optional(),
});
export const updateFeeSchema = createFeeSchema.partial();

export const createPaymentSchema = z.object({
  receiptCode: z.string().trim().min(1).optional(),
  studentId: z.string().trim().min(1),
  feeInvoiceId: z.string().trim().min(1).optional(),
  term: z.string().trim().min(1).optional(),
  method: z.nativeEnum(PaymentMethod),
  amountPesewas: z.number().int().min(1),
  paidAt: z
    .string()
    .refine((val) => !Number.isNaN(Date.parse(val)), 'Invalid paidAt date')
    .optional(),
  status: z.nativeEnum(PaymentStatus).optional(),
  providerRef: z.string().trim().min(1).optional(),
});

export const updatePaymentStatusSchema = z.object({
  status: z.nativeEnum(PaymentStatus),
});

export const createAnnouncementSchema = z.object({
  code: z.string().trim().min(1).optional(),
  title: z.string().trim().min(1),
  body: z.string().optional(),
  audience: z.string().trim().min(1),
  publishedAt: z
    .string()
    .refine((val) => !Number.isNaN(Date.parse(val)), 'Invalid publishedAt date')
    .optional(),
  status: z.nativeEnum(AnnouncementStatus).optional(),
});
export const updateAnnouncementSchema = createAnnouncementSchema.partial();

export const createCalendarEventSchema = z.object({
  code: z.string().trim().min(1).optional(),
  title: z.string().trim().min(1),
  eventDate: z.string().refine((val) => !Number.isNaN(Date.parse(val)), 'Invalid eventDate'),
  type: z.nativeEnum(CalendarEventType).optional(),
  audience: z.string().trim().min(1),
});
export const updateCalendarEventSchema = createCalendarEventSchema.partial();

export const updateSettingsSchema = z.object({
  schoolName: z.string().trim().min(1).optional(),
  location: z.string().trim().min(1).optional(),
  motto: z.string().trim().optional(),
  contactEmail: z.string().trim().email().optional(),
  contactPhone: z.string().trim().min(1).optional(),
  headmasterName: z.string().trim().min(1).optional(),
  bursarName: z.string().trim().min(1).optional(),
  brandColor: z
    .string()
    .trim()
    .regex(/^#[0-9a-fA-F]{6}$/, 'brandColor must be a 6-digit hex color.')
    .optional(),
  academicYear: z.string().trim().min(1).optional(),
  currentTerm: z.string().trim().min(1).optional(),
  terms: z.array(z.string().trim().min(1)).min(1).optional(),
  termStartDate: z
    .string()
    .refine((val) => !Number.isNaN(Date.parse(val)), 'Invalid termStartDate')
    .optional(),
  termEndDate: z
    .string()
    .refine((val) => !Number.isNaN(Date.parse(val)), 'Invalid termEndDate')
    .optional(),
  caWeight: z.number().int().min(0).max(100).optional(),
  examWeight: z.number().int().min(0).max(100).optional(),
  gradeAThreshold: z.number().int().min(1).max(99).optional(),
  gradeBThreshold: z.number().int().min(1).max(98).optional(),
  gradeCThreshold: z.number().int().min(1).max(97).optional(),
  gradeDThreshold: z.number().int().min(1).max(96).optional(),
  currencyCode: z.enum(['GHS', 'USD', 'GBP', 'EUR']).optional(),
  defaultTermFeePesewas: z.number().int().min(0).optional(),
  paymentGraceDays: z.number().int().min(0).max(180).optional(),
  allowPartPayment: z.boolean().optional(),
  acceptedChannels: z.array(z.nativeEnum(PaymentMethod)).min(1).optional(),
  momoProvider: z.string().trim().min(1).optional(),
  momoMerchantId: z.string().trim().optional(),
  invoicePrefix: z.string().trim().min(1).optional(),
  receiptPrefix: z.string().trim().min(1).optional(),
  lateFeePenaltyPercent: z.number().min(0).max(100).optional(),
  compactMode: z.boolean().optional(),
  rowsPerPageDefault: z
    .number()
    .int()
    .refine((v) => [10, 25, 50, 100].includes(v), 'rowsPerPageDefault must be 10, 25, 50, or 100')
    .optional(),
  enableCsvExport: z.boolean().optional(),
  portalNotice: z.string().optional(),
  smsFeeReminders: z.boolean().optional(),
  smsAttendanceAlerts: z.boolean().optional(),
  emailWeeklyDigest: z.boolean().optional(),
  portalMaintenanceLock: z.boolean().optional(),
  section: z.string().trim().optional(),
});

export const createReportSnapshotSchema = z.object({
  title: z.string().trim().min(1),
  tab: z.string().trim().min(1),
  tabLabel: z.string().trim().min(1),
  summaryNote: z.string().optional(),
  filterSummary: z.string().trim().min(1),
  rowCount: z.number().int().min(0),
  filters: z.record(z.unknown()),
  kpis: z.array(z.record(z.unknown())),
});

export const createClassroomSchema = z.object({
  name: z.string().trim().min(1, 'Class name is required.').max(60),
  level: z.string().trim().min(1).max(40).optional().default('JHS'),
  room: z.string().trim().max(60).optional().default(''),
  capacity: z.number().int().min(1).max(200).optional().default(40),
  classTeacherName: z.string().trim().max(120).optional().default(''),
  academicYear: z.string().trim().max(20).optional(),
});
export const updateClassroomSchema = createClassroomSchema.partial();

export const createSubjectSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2, 'Subject code must be 2–12 characters.')
    .max(12)
    .regex(/^[a-zA-Z0-9-]+$/, 'Subject code must use letters, numbers, or hyphens.'),
  name: z.string().trim().min(2, 'Subject name is required.').max(80),
  department: z.string().trim().max(60).optional().default('General'),
  isCore: z.boolean().optional().default(true),
});

const HH_MM_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

export const createTimetableSlotSchema = z.object({
  className: z.string().trim().min(1, 'Class name is required.').max(60),
  dayOfWeek: z.nativeEnum(DayOfWeek),
  startTime: z.string().trim().regex(HH_MM_REGEX, 'startTime must be HH:MM (24h).'),
  endTime: z.string().trim().regex(HH_MM_REGEX, 'endTime must be HH:MM (24h).'),
  subjectName: z.string().trim().min(1, 'Subject is required.').max(80),
  teacherName: z.string().trim().max(120).optional().default(''),
  room: z.string().trim().max(60).optional().default(''),
});

export const bulkAttendanceSchema = z.object({
  className: z.string().trim().min(1),
  date: z.string().refine((val) => !Number.isNaN(Date.parse(val)), 'Invalid date'),
  term: z.string().trim().min(1).optional(),
  entries: z
    .array(
      z.object({
        studentId: z.string().trim().min(1),
        status: z.nativeEnum(AttendanceStatus),
      }),
    )
    .min(1, 'At least one student attendance entry is required.')
    .max(200),
});

export const bulkResultsSchema = z.object({
  className: z.string().trim().min(1),
  subject: z.string().trim().min(1),
  term: z.string().trim().min(1).optional(),
  entries: z
    .array(
      z.object({
        studentId: z.string().trim().min(1),
        caScore: z.number().min(0).max(100),
        examScore: z.number().min(0).max(100),
      }),
    )
    .min(1, 'At least one student score entry is required.')
    .max(200),
});

export const promoteStudentsSchema = z
  .object({
    fromClass: z.string().trim().min(1, 'Source class is required.'),
    action: z.enum(['PROMOTE', 'GRADUATE']),
    toClass: z.string().trim().min(1).max(60).optional(),
    studentIds: z.array(z.string().trim().min(1)).optional(),
  })
  .refine(
    (data) => data.action === 'GRADUATE' || Boolean(data.toClass && data.toClass !== data.fromClass),
    {
      message: 'A different target class (toClass) is required when promoting students.',
      path: ['toClass'],
    },
  );

const ATTACHMENT_URL_SCHEMA = z
  .string()
  .trim()
  .refine(
    (val) =>
      val === '' ||
      val.startsWith('/api/v1/media/') ||
      /^https?:\/\/.+/i.test(val),
    'Must be a valid http(s) URL or uploaded media path.',
  )
  .optional()
  .nullable();

export const createAssignmentSchema = z.object({
  title: z.string().trim().min(2, 'Assignment title is required.').max(160),
  subject: z.string().trim().min(1, 'Subject is required.').max(80),
  className: z.string().trim().min(1, 'Class is required.').max(60),
  term: z.string().trim().min(1).optional(),
  description: z.string().trim().max(4000).optional().default(''),
  dueDate: z.string().refine((val) => !Number.isNaN(Date.parse(val)), 'Invalid dueDate'),
  maxScore: z.number().int().min(1).max(1000).optional().default(20),
  attachmentUrl: ATTACHMENT_URL_SCHEMA,
  status: z.nativeEnum(AssignmentStatus).optional().default(AssignmentStatus.OPEN),
});
export const updateAssignmentSchema = createAssignmentSchema.partial();

export const submitAssignmentSchema = z.object({
  content: z.string().trim().min(2, 'Submission response is required.').max(6000),
  attachmentUrl: ATTACHMENT_URL_SCHEMA,
});

export const gradeSubmissionSchema = z.object({
  studentId: z.string().trim().min(1),
  score: z.number().min(0).max(1000),
  feedback: z.string().trim().max(2000).optional().default(''),
});
