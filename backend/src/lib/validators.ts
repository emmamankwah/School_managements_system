import {
  AnnouncementStatus,
  AttendanceStatus,
  CalendarEventType,
  FeeStatus,
  PaymentMethod,
  PaymentStatus,
  RecordStatus,
} from '@prisma/client';
import { z } from 'zod';

export const loginSchema = z.object({
  institutionCode: z.string().trim().min(1),
  email: z.string().trim().email(),
  password: z.string().min(6),
});

export const refreshSchema = z.object({
  refreshToken: z.string().min(1),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(6),
  newPassword: z
    .string()
    .min(8, 'Password must be at least 8 characters long.')
    .max(128, 'Password must be at most 128 characters long.'),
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
