import { AttendanceStatus, DayOfWeek, OtpPurpose, PaymentMethod, Role, SchoolStatus } from '@prisma/client';
import { describe, expect, it } from 'vitest';
import { parsePagination } from './http';
import {
  adminCreateSchoolSchema,
  adminUpdateSchoolSchema,
  adminUpdateUserSchema,
  bulkAttendanceSchema,
  bulkResultsSchema,
  createAssignmentSchema,
  createClassroomSchema,
  createPaymentSchema,
  createSubjectSchema,
  createTimetableSlotSchema,
  createUserSchema,
  forgotPasswordSchema,
  promoteStudentsSchema,
  registerSchoolSchema,
  requestOtpSchema,
  resetPasswordSchema,
  submitAssignmentSchema,
  updateSettingsSchema,
  updateUserSchema,
  verifyOtpSchema,
} from './validators';

describe('validators & pagination', () => {
  it('caps pageSize at 100 and normalizes invalid query params', () => {
    const params = new URLSearchParams({ page: '0', pageSize: '500', search: ' Ama ' });
    expect(parsePagination(params)).toEqual({
      page: 1,
      pageSize: 100,
      skip: 0,
      search: 'Ama',
      className: undefined,
      term: undefined,
      status: undefined,
    });
  });

  it('validates payment payloads with integer pesewas', () => {
    expect(() =>
      createPaymentSchema.parse({
        studentId: 'stu-1',
        method: PaymentMethod.MOBILE_MONEY,
        amountPesewas: 50000,
      }),
    ).not.toThrow();

    expect(() =>
      createPaymentSchema.parse({
        studentId: 'stu-1',
        method: PaymentMethod.MOBILE_MONEY,
        amountPesewas: 0,
      }),
    ).toThrow();
  });

  it('validates settings hex brand color and rowsPerPageDefault', () => {
    expect(() =>
      updateSettingsSchema.parse({ brandColor: '#3177df', rowsPerPageDefault: 25 }),
    ).not.toThrow();

    expect(() =>
      updateSettingsSchema.parse({ brandColor: 'blue' }),
    ).toThrow();

    expect(() =>
      updateSettingsSchema.parse({ rowsPerPageDefault: 30 }),
    ).toThrow();
  });

  it('validates school registration payloads and rejects malformed institution codes', () => {
    expect(() =>
      registerSchoolSchema.parse({
        schoolName: 'Accra Heritage School',
        institutionCode: 'heritage.edupulse.gh',
        location: 'Accra, Ghana',
        contactPhone: '024 555 1212',
        headmasterName: 'Dr. Kojo Mensah',
        email: 'headmaster@heritage.edupulse.gh',
        password: 'StrongPassword@2026',
      }),
    ).not.toThrow();

    expect(() =>
      registerSchoolSchema.parse({
        schoolName: 'Accra Heritage School',
        institutionCode: 'bad code!',
        location: 'Accra, Ghana',
        contactPhone: '024 555 1212',
        headmasterName: 'Dr. Kojo Mensah',
        email: 'headmaster@heritage.edupulse.gh',
        password: 'StrongPassword@2026',
      }),
    ).toThrow();
  });

  it('validates admin user creation and update schemas', () => {
    expect(() =>
      createUserSchema.parse({
        email: 'bursar2@adom.edupulse.gh',
        fullName: 'Abena Boateng',
        role: Role.BURSAR,
        password: 'StrongPassword@2026',
      }),
    ).not.toThrow();

    expect(() =>
      createUserSchema.parse({
        email: 'bad-email',
        fullName: 'A',
        role: Role.BURSAR,
        password: 'short',
      }),
    ).toThrow();

    expect(() =>
      updateUserSchema.parse({
        isActive: false,
        role: Role.TEACHER,
      }),
    ).not.toThrow();
  });

  it('validates forgot-password and reset-password payloads', () => {
    expect(() =>
      forgotPasswordSchema.parse({
        institutionCode: 'adom.edupulse.gh',
        email: 'headmaster@adom.edupulse.gh',
      }),
    ).not.toThrow();

    expect(() =>
      resetPasswordSchema.parse({
        token: 'a'.repeat(64),
        newPassword: 'NewStrongPassword@2026',
      }),
    ).not.toThrow();

    expect(() =>
      resetPasswordSchema.parse({
        token: 'too-short',
        newPassword: 'short',
      }),
    ).toThrow();
  });

  it('validates OTP request and 6-digit verification payloads', () => {
    const parsedReq = requestOtpSchema.parse({
      institutionCode: 'adom.edupulse.gh',
      email: 'headmaster@adom.edupulse.gh',
    });
    expect(parsedReq.purpose).toBe(OtpPurpose.LOGIN);

    expect(() =>
      verifyOtpSchema.parse({
        institutionCode: 'adom.edupulse.gh',
        email: 'headmaster@adom.edupulse.gh',
        code: '482910',
        purpose: OtpPurpose.PASSWORD_RESET,
      }),
    ).not.toThrow();

    expect(() =>
      verifyOtpSchema.parse({
        institutionCode: 'adom.edupulse.gh',
        email: 'headmaster@adom.edupulse.gh',
        code: '12ab56',
      }),
    ).toThrow();
  });

  it('validates Super-Admin school and user governance schemas', () => {
    const school = adminCreateSchoolSchema.parse({
      schoolName: 'Kumasi Science Academy',
      institutionCode: 'kumasi.edupulse.gh',
      location: 'Kumasi · Ghana',
      contactPhone: '024 888 1234',
      headmasterName: 'Dr. Kofi Mensah',
      email: 'head@kumasi.edupulse.gh',
      password: 'StrongPassword@2026',
    });
    expect(school.status).toBe(SchoolStatus.ACTIVE);

    expect(() =>
      adminUpdateSchoolSchema.parse({
        status: SchoolStatus.SUSPENDED,
        suspendedReason: 'Billing overdue',
      }),
    ).not.toThrow();

    expect(() =>
      adminUpdateUserSchema.parse({
        isActive: false,
        role: Role.HEADMASTER,
      }),
    ).not.toThrow();
  });

  it('validates Academics classroom, timetable, bulk roll-call/gradebook, promotion, and assignment schemas', () => {
    expect(createClassroomSchema.parse({ name: 'JHS 2A' }).capacity).toBe(40);
    expect(createSubjectSchema.parse({ code: 'MTH', name: 'Mathematics' }).isCore).toBe(true);
    expect(() =>
      createTimetableSlotSchema.parse({
        className: 'JHS 2',
        dayOfWeek: DayOfWeek.MONDAY,
        startTime: '08:00',
        endTime: '09:00',
        subjectName: 'Mathematics',
      }),
    ).not.toThrow();

    expect(() =>
      bulkAttendanceSchema.parse({
        className: 'JHS 2',
        date: '2026-12-23',
        entries: [{ studentId: 'stu-1', status: AttendanceStatus.PRESENT }],
      }),
    ).not.toThrow();

    expect(() =>
      bulkResultsSchema.parse({
        className: 'JHS 2',
        subject: 'Mathematics',
        entries: [{ studentId: 'stu-1', caScore: 34, examScore: 52 }],
      }),
    ).not.toThrow();

    expect(() =>
      promoteStudentsSchema.parse({ fromClass: 'JHS 1', toClass: 'JHS 2', action: 'PROMOTE' }),
    ).not.toThrow();
    expect(() =>
      promoteStudentsSchema.parse({ fromClass: 'JHS 1', toClass: 'JHS 1', action: 'PROMOTE' }),
    ).toThrow();
    expect(() =>
      promoteStudentsSchema.parse({ fromClass: 'JHS 3', action: 'GRADUATE' }),
    ).not.toThrow();

    expect(() =>
      createAssignmentSchema.parse({
        title: 'Algebra Homework',
        subject: 'Mathematics',
        className: 'JHS 2',
        dueDate: '2026-12-30T17:00:00.000Z',
        maxScore: 20,
      }),
    ).not.toThrow();
    expect(() => submitAssignmentSchema.parse({ content: 'My completed solutions' })).not.toThrow();
  });
});
