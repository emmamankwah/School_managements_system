import {
  AnnouncementStatus,
  AssignmentStatus,
  AttendanceStatus,
  CalendarEventType,
  DayOfWeek,
  FeeStatus,
  GradeLetter,
  PaymentMethod,
  PaymentStatus,
  PrismaClient,
  RecordStatus,
  Role,
} from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  const passwordHash = await bcrypt.hash('EduPulse@2026', 10);

  // 0. Upsert Platform HQ tenant + Super-Admin account
  const platformSchool = await prisma.school.upsert({
    where: { institutionCode: 'platform.edupulse.gh' },
    update: {},
    create: {
      institutionCode: 'platform.edupulse.gh',
      schoolName: 'EduPulse Platform HQ',
      location: 'Accra · Ghana',
      motto: 'National School Administration Platform',
      contactEmail: 'superadmin@edupulse.gh',
      contactPhone: '+233 30 200 0000',
      headmasterName: 'Platform Operations',
      bursarName: 'Platform Billing',
      brandColor: '#0f172a',
      settings: {
        create: {
          academicYear: '2026/27',
          currentTerm: 'Term 1',
          terms: ['Term 1', 'Term 2', 'Term 3'],
          termStartDate: new Date('2026-09-07'),
          termEndDate: new Date('2026-12-18'),
        },
      },
    },
  });

  await prisma.user.upsert({
    where: {
      schoolId_email: { schoolId: platformSchool.id, email: 'superadmin@edupulse.gh' },
    },
    update: { role: Role.SUPER_ADMIN, isActive: true },
    create: {
      schoolId: platformSchool.id,
      email: 'superadmin@edupulse.gh',
      passwordHash,
      fullName: 'EduPulse Super Admin',
      phone: '+233 30 200 0000',
      role: Role.SUPER_ADMIN,
      isActive: true,
      emailVerifiedAt: new Date(),
    },
  });

  // 1. Upsert default demo school (Adom Academy)
  const school = await prisma.school.upsert({
    where: { institutionCode: 'adom.edupulse.gh' },
    update: {},
    create: {
      institutionCode: 'adom.edupulse.gh',
      schoolName: 'Adom Academy',
      location: 'Accra · Ghana',
      motto: 'Excellence, Discipline & Service',
      contactEmail: 'hello@adom.edupulse.gh',
      contactPhone: '+233 30 255 0182',
      headmasterName: 'Dr. Ama Ofori',
      bursarName: 'Akosua Owusu',
      brandColor: '#3177df',
      settings: {
        create: {
          academicYear: '2026/27',
          currentTerm: 'Term 1',
          terms: ['Term 1', 'Term 2', 'Term 3'],
          termStartDate: new Date('2026-09-07'),
          termEndDate: new Date('2026-12-18'),
          caWeight: 40,
          examWeight: 60,
          gradeAThreshold: 80,
          gradeBThreshold: 70,
          gradeCThreshold: 60,
          gradeDThreshold: 50,
          currencyCode: 'GHS',
          defaultTermFeePesewas: 125000,
          paymentGraceDays: 14,
          allowPartPayment: true,
          acceptedChannels: [
            PaymentMethod.MOBILE_MONEY,
            PaymentMethod.BANK_TRANSFER,
            PaymentMethod.CASH,
            PaymentMethod.CARD,
          ],
          momoProvider: 'MTN MoMo',
          momoMerchantId: 'MOMO-ADOM-4410',
          invoicePrefix: 'INV',
          receiptPrefix: 'TXN',
          lateFeePenaltyPercent: 5,
          compactMode: false,
          rowsPerPageDefault: 25,
          enableCsvExport: true,
          portalNotice: '',
          smsFeeReminders: true,
          smsAttendanceAlerts: true,
          emailWeeklyDigest: false,
          portalMaintenanceLock: false,
        },
      },
    },
  });

  // 2. Upsert 5 role-scoped demo users
  const [headmaster, teacherUser, bursar, studentUser, parentUser] = await Promise.all([
    prisma.user.upsert({
      where: { schoolId_email: { schoolId: school.id, email: 'headmaster@adom.edupulse.gh' } },
      update: {},
      create: {
        schoolId: school.id,
        email: 'headmaster@adom.edupulse.gh',
        passwordHash,
        fullName: 'Dr. Ama Ofori',
        phone: '+233 30 255 0182',
        role: Role.HEADMASTER,
        emailVerifiedAt: new Date(),
      },
    }),
    prisma.user.upsert({
      where: { schoolId_email: { schoolId: school.id, email: 'teacher@adom.edupulse.gh' } },
      update: {},
      create: {
        schoolId: school.id,
        email: 'teacher@adom.edupulse.gh',
        passwordHash,
        fullName: 'Esi Addo',
        phone: '024 621 0918',
        role: Role.TEACHER,
        emailVerifiedAt: new Date(),
      },
    }),
    prisma.user.upsert({
      where: { schoolId_email: { schoolId: school.id, email: 'bursar@adom.edupulse.gh' } },
      update: {},
      create: {
        schoolId: school.id,
        email: 'bursar@adom.edupulse.gh',
        passwordHash,
        fullName: 'Akosua Owusu',
        phone: '+233 24 111 2233',
        role: Role.BURSAR,
        emailVerifiedAt: new Date(),
      },
    }),
    prisma.user.upsert({
      where: { schoolId_email: { schoolId: school.id, email: 'student@adom.edupulse.gh' } },
      update: {},
      create: {
        schoolId: school.id,
        email: 'student@adom.edupulse.gh',
        passwordHash,
        fullName: 'Ama Serwaa Mensah',
        phone: '024 555 0182',
        role: Role.STUDENT,
        emailVerifiedAt: new Date(),
      },
    }),
    prisma.user.upsert({
      where: { schoolId_email: { schoolId: school.id, email: 'parent@adom.edupulse.gh' } },
      update: {},
      create: {
        schoolId: school.id,
        email: 'parent@adom.edupulse.gh',
        passwordHash,
        fullName: 'Kwame Mensah',
        phone: '024 555 0182',
        role: Role.PARENT,
        emailVerifiedAt: new Date(),
      },
    }),
  ]);

  // 3. Seed Students
  const studentSeed = [
    {
      studentCode: 'EP-2024-001',
      fullName: 'Ama Serwaa Mensah',
      className: 'JHS 2',
      guardianName: 'Kwame Mensah',
      guardianPhone: '024 555 0182',
      userId: studentUser.id,
    },
    {
      studentCode: 'EP-2024-002',
      fullName: 'Kofi Asante',
      className: 'JHS 2',
      guardianName: 'Abena Asante',
      guardianPhone: '020 814 2093',
    },
    {
      studentCode: 'EP-2024-003',
      fullName: 'Abena Owusu',
      className: 'Primary 6',
      guardianName: 'Daniel Owusu',
      guardianPhone: '055 720 4108',
    },
    {
      studentCode: 'EP-2024-004',
      fullName: 'Yaw Boateng',
      className: 'JHS 1',
      guardianName: 'Grace Boateng',
      guardianPhone: '024 308 6612',
    },
    {
      studentCode: 'EP-2024-005',
      fullName: 'Akua Frimpong',
      className: 'JHS 3',
      guardianName: 'Isaac Frimpong',
      guardianPhone: '050 912 4401',
    },
    {
      studentCode: 'EP-2024-006',
      fullName: 'Nana Kwesi Appiah',
      className: 'Primary 6',
      guardianName: 'Beatrice Appiah',
      guardianPhone: '027 440 8821',
    },
  ];

  const studentsByCode = new Map<string, { id: string; className: string }>();
  for (const s of studentSeed) {
    const rec = await prisma.student.upsert({
      where: { schoolId_studentCode: { schoolId: school.id, studentCode: s.studentCode } },
      update: {},
      create: {
        schoolId: school.id,
        studentCode: s.studentCode,
        fullName: s.fullName,
        className: s.className,
        guardianName: s.guardianName,
        guardianPhone: s.guardianPhone,
        userId: s.userId ?? null,
        status: RecordStatus.ACTIVE,
      },
    });
    studentsByCode.set(s.studentCode, { id: rec.id, className: rec.className });
  }

  // Link demo Parent (Kwame Mensah) to Ama Serwaa Mensah
  const ama = studentsByCode.get('EP-2024-001')!;
  await prisma.guardianStudent.upsert({
    where: { guardianUserId_studentId: { guardianUserId: parentUser.id, studentId: ama.id } },
    update: {},
    create: {
      guardianUserId: parentUser.id,
      studentId: ama.id,
      relationship: 'Father',
    },
  });

  // 4. Seed Teachers
  const teacherSeed = [
    {
      teacherCode: 'T-018',
      fullName: 'Esi Addo',
      subject: 'Mathematics',
      className: 'JHS 2',
      phone: '024 621 0918',
      userId: teacherUser.id,
    },
    {
      teacherCode: 'T-021',
      fullName: 'Samuel Osei',
      subject: 'Integrated Science',
      className: 'JHS 1',
      phone: '020 405 7721',
    },
    {
      teacherCode: 'T-024',
      fullName: 'Comfort Nkrumah',
      subject: 'English Language',
      className: 'JHS 3',
      phone: '055 119 3024',
    },
    {
      teacherCode: 'T-027',
      fullName: 'Francis Tetteh',
      subject: 'Social Studies',
      className: 'Primary 6',
      phone: '024 881 5109',
    },
  ];

  for (const t of teacherSeed) {
    await prisma.teacher.upsert({
      where: { schoolId_teacherCode: { schoolId: school.id, teacherCode: t.teacherCode } },
      update: {},
      create: {
        schoolId: school.id,
        teacherCode: t.teacherCode,
        fullName: t.fullName,
        subject: t.subject,
        className: t.className,
        phone: t.phone,
        userId: t.userId ?? null,
        status: RecordStatus.ACTIVE,
      },
    });
  }

  // 5. Seed Attendance
  const attendanceSeed: Array<{ code: string; status: AttendanceStatus }> = [
    { code: 'EP-2024-001', status: AttendanceStatus.PRESENT },
    { code: 'EP-2024-002', status: AttendanceStatus.LATE },
    { code: 'EP-2024-003', status: AttendanceStatus.PRESENT },
    { code: 'EP-2024-004', status: AttendanceStatus.PRESENT },
    { code: 'EP-2024-005', status: AttendanceStatus.PRESENT },
    { code: 'EP-2024-006', status: AttendanceStatus.ABSENT },
  ];

  const attendanceDate = new Date('2026-11-28');
  for (const a of attendanceSeed) {
    const st = studentsByCode.get(a.code)!;
    await prisma.attendance.upsert({
      where: {
        schoolId_studentId_date: {
          schoolId: school.id,
          studentId: st.id,
          date: attendanceDate,
        },
      },
      update: {},
      create: {
        schoolId: school.id,
        studentId: st.id,
        className: st.className,
        term: 'Term 1',
        date: attendanceDate,
        status: a.status,
        recordedByUserId: teacherUser.id,
      },
    });
  }

  // 6. Seed Results
  const resultsSeed: Array<{
    code: string;
    subject: string;
    ca: number;
    exam: number;
    total: number;
    grade: GradeLetter;
  }> = [
    { code: 'EP-2024-001', subject: 'Mathematics', ca: 34, exam: 52, total: 86, grade: GradeLetter.A },
    { code: 'EP-2024-002', subject: 'Mathematics', ca: 28, exam: 44, total: 72, grade: GradeLetter.B },
    { code: 'EP-2024-001', subject: 'Integrated Science', ca: 36, exam: 49, total: 85, grade: GradeLetter.A },
    { code: 'EP-2024-003', subject: 'English Language', ca: 32, exam: 46, total: 78, grade: GradeLetter.B },
    { code: 'EP-2024-004', subject: 'Integrated Science', ca: 25, exam: 39, total: 64, grade: GradeLetter.C },
    { code: 'EP-2024-005', subject: 'English Language', ca: 35, exam: 51, total: 86, grade: GradeLetter.A },
    { code: 'EP-2024-006', subject: 'Social Studies', ca: 21, exam: 33, total: 54, grade: GradeLetter.D },
    { code: 'EP-2024-002', subject: 'Social Studies', ca: 18, exam: 26, total: 44, grade: GradeLetter.E },
  ];

  for (const r of resultsSeed) {
    const st = studentsByCode.get(r.code)!;
    await prisma.result.upsert({
      where: {
        schoolId_studentId_term_subject: {
          schoolId: school.id,
          studentId: st.id,
          term: 'Term 1',
          subject: r.subject,
        },
      },
      update: {},
      create: {
        schoolId: school.id,
        studentId: st.id,
        className: st.className,
        term: 'Term 1',
        subject: r.subject,
        caScore: r.ca,
        examScore: r.exam,
        totalScore: r.total,
        grade: r.grade,
        recordedByUserId: teacherUser.id,
      },
    });
  }

  // 7. Seed Fees (stored in integer pesewas: GHS 1,250 = 125000)
  const feesSeed = [
    { invoiceCode: 'INV-091', studentCode: 'EP-2024-001', amount: 125000, paid: 100000, balance: 25000, status: FeeStatus.PART_PAID },
    { invoiceCode: 'INV-092', studentCode: 'EP-2024-002', amount: 125000, paid: 125000, balance: 0, status: FeeStatus.PAID },
    { invoiceCode: 'INV-093', studentCode: 'EP-2024-003', amount: 110000, paid: 110000, balance: 0, status: FeeStatus.PAID },
    { invoiceCode: 'INV-094', studentCode: 'EP-2024-004', amount: 120000, paid: 60000, balance: 60000, status: FeeStatus.PART_PAID },
    { invoiceCode: 'INV-095', studentCode: 'EP-2024-005', amount: 135000, paid: 135000, balance: 0, status: FeeStatus.PAID },
    { invoiceCode: 'INV-096', studentCode: 'EP-2024-006', amount: 110000, paid: 0, balance: 110000, status: FeeStatus.OVERDUE },
  ];

  const invoicesByCode = new Map<string, string>();
  for (const f of feesSeed) {
    const st = studentsByCode.get(f.studentCode)!;
    const inv = await prisma.feeInvoice.upsert({
      where: { schoolId_invoiceCode: { schoolId: school.id, invoiceCode: f.invoiceCode } },
      update: {},
      create: {
        schoolId: school.id,
        invoiceCode: f.invoiceCode,
        studentId: st.id,
        className: st.className,
        term: 'Term 1',
        amountPesewas: f.amount,
        paidPesewas: f.paid,
        balancePesewas: f.balance,
        status: f.status,
      },
    });
    invoicesByCode.set(f.invoiceCode, inv.id);
  }

  // 8. Seed Payments
  const paymentsSeed = [
    { receiptCode: 'TXN-88241', studentCode: 'EP-2024-001', invoiceCode: 'INV-091', method: PaymentMethod.MOBILE_MONEY, amount: 50000, paidAt: '2026-11-28', status: PaymentStatus.SUCCESSFUL },
    { receiptCode: 'TXN-88242', studentCode: 'EP-2024-002', invoiceCode: 'INV-092', method: PaymentMethod.BANK_TRANSFER, amount: 125000, paidAt: '2026-11-26', status: PaymentStatus.SUCCESSFUL },
    { receiptCode: 'TXN-88243', studentCode: 'EP-2024-003', invoiceCode: 'INV-093', method: PaymentMethod.MOBILE_MONEY, amount: 110000, paidAt: '2026-11-24', status: PaymentStatus.SUCCESSFUL },
    { receiptCode: 'TXN-88244', studentCode: 'EP-2024-004', invoiceCode: 'INV-094', method: PaymentMethod.CASH, amount: 60000, paidAt: '2026-11-22', status: PaymentStatus.SUCCESSFUL },
    { receiptCode: 'TXN-88245', studentCode: 'EP-2024-005', invoiceCode: 'INV-095', method: PaymentMethod.CARD, amount: 135000, paidAt: '2026-11-20', status: PaymentStatus.SUCCESSFUL },
    { receiptCode: 'TXN-88246', studentCode: 'EP-2024-001', invoiceCode: 'INV-091', method: PaymentMethod.MOBILE_MONEY, amount: 50000, paidAt: '2026-11-14', status: PaymentStatus.PENDING },
  ];

  for (const p of paymentsSeed) {
    const st = studentsByCode.get(p.studentCode)!;
    await prisma.payment.upsert({
      where: { schoolId_receiptCode: { schoolId: school.id, receiptCode: p.receiptCode } },
      update: {},
      create: {
        schoolId: school.id,
        receiptCode: p.receiptCode,
        studentId: st.id,
        feeInvoiceId: invoicesByCode.get(p.invoiceCode) ?? null,
        term: 'Term 1',
        method: p.method,
        amountPesewas: p.amount,
        paidAt: new Date(p.paidAt),
        status: p.status,
        recordedByUserId: bursar.id,
      },
    });
  }

  // 9. Seed Announcements & Calendar Events
  const announcementsSeed = [
    { code: 'AN-20', title: 'Term 1 examination timetable published', date: '2026-11-26', audience: 'Students & parents' },
    { code: 'AN-21', title: 'Parent–Teacher Conference scheduled for Friday', date: '2026-11-24', audience: 'All guardians' },
    { code: 'AN-22', title: 'Term 1 fee balance clearance reminder', date: '2026-11-21', audience: 'Parents & bursar office' },
  ];

  for (const a of announcementsSeed) {
    await prisma.announcement.upsert({
      where: { schoolId_code: { schoolId: school.id, code: a.code } },
      update: {},
      create: {
        schoolId: school.id,
        code: a.code,
        title: a.title,
        publishedAt: new Date(a.date),
        audience: a.audience,
        status: AnnouncementStatus.PUBLISHED,
        createdByUserId: headmaster.id,
      },
    });
  }

  const calendarSeed = [
    { code: 'EV-101', title: 'End of Term Examinations', date: '2026-12-07', type: CalendarEventType.EXAMINATION, audience: 'All students' },
    { code: 'EV-102', title: 'Parent–Teacher Conference', date: '2026-12-04', type: CalendarEventType.MEETING, audience: 'Parents & teachers' },
    { code: 'EV-103', title: 'Term 1 Closing & Report Distribution', date: '2026-12-18', type: CalendarEventType.ACADEMIC, audience: 'Whole school' },
  ];

  for (const c of calendarSeed) {
    await prisma.calendarEvent.upsert({
      where: { schoolId_code: { schoolId: school.id, code: c.code } },
      update: {},
      create: {
        schoolId: school.id,
        code: c.code,
        title: c.title,
        eventDate: new Date(c.date),
        type: c.type,
        audience: c.audience,
        createdByUserId: headmaster.id,
      },
    });
  }

  // 10. Seed Classrooms, Subjects, Weekly Timetable & Sample Assignments
  const classroomsSeed = [
    { name: 'Primary 6', level: 'Primary', room: 'Block A · Rm 6', capacity: 35, classTeacherName: 'Abena Boateng' },
    { name: 'JHS 1', level: 'JHS', room: 'Block B · Rm 1', capacity: 40, classTeacherName: 'Kojo Appiah' },
    { name: 'JHS 2', level: 'JHS', room: 'Block B · Rm 2', capacity: 40, classTeacherName: 'Esi Addo' },
    { name: 'JHS 3', level: 'JHS', room: 'Block B · Rm 3', capacity: 38, classTeacherName: 'Yaw Mensah' },
  ];

  for (const cls of classroomsSeed) {
    await prisma.classroom.upsert({
      where: { schoolId_name: { schoolId: school.id, name: cls.name } },
      update: {},
      create: {
        schoolId: school.id,
        ...cls,
        academicYear: '2026/27',
      },
    });
  }

  const subjectsSeed = [
    { code: 'MTH', name: 'Mathematics', department: 'STEM', isCore: true },
    { code: 'ENG', name: 'English Language', department: 'Languages', isCore: true },
    { code: 'SCI', name: 'Integrated Science', department: 'STEM', isCore: true },
    { code: 'SOC', name: 'Social Studies', department: 'Humanities', isCore: true },
    { code: 'ICT', name: 'Computing', department: 'STEM', isCore: false },
  ];

  for (const sub of subjectsSeed) {
    await prisma.subject.upsert({
      where: { schoolId_code: { schoolId: school.id, code: sub.code } },
      update: {},
      create: {
        schoolId: school.id,
        ...sub,
      },
    });
  }

  const timetableSeed = [
    { className: 'JHS 2', dayOfWeek: DayOfWeek.MONDAY, startTime: '08:00', endTime: '09:00', subjectName: 'Mathematics', teacherName: 'Esi Addo', room: 'Block B · Rm 2' },
    { className: 'JHS 2', dayOfWeek: DayOfWeek.MONDAY, startTime: '09:15', endTime: '10:15', subjectName: 'English Language', teacherName: 'Kojo Appiah', room: 'Block B · Rm 2' },
    { className: 'JHS 2', dayOfWeek: DayOfWeek.TUESDAY, startTime: '08:00', endTime: '09:00', subjectName: 'Integrated Science', teacherName: 'Yaw Mensah', room: 'Science Lab 1' },
    { className: 'JHS 2', dayOfWeek: DayOfWeek.TUESDAY, startTime: '10:30', endTime: '11:30', subjectName: 'Social Studies', teacherName: 'Abena Boateng', room: 'Block B · Rm 2' },
    { className: 'JHS 2', dayOfWeek: DayOfWeek.WEDNESDAY, startTime: '08:00', endTime: '09:00', subjectName: 'Mathematics', teacherName: 'Esi Addo', room: 'Block B · Rm 2' },
    { className: 'JHS 2', dayOfWeek: DayOfWeek.WEDNESDAY, startTime: '11:30', endTime: '12:30', subjectName: 'Computing', teacherName: 'Esi Addo', room: 'ICT Lab' },
    { className: 'JHS 2', dayOfWeek: DayOfWeek.THURSDAY, startTime: '08:00', endTime: '09:00', subjectName: 'English Language', teacherName: 'Kojo Appiah', room: 'Block B · Rm 2' },
    { className: 'JHS 2', dayOfWeek: DayOfWeek.THURSDAY, startTime: '09:15', endTime: '10:15', subjectName: 'Integrated Science', teacherName: 'Yaw Mensah', room: 'Science Lab 1' },
    { className: 'JHS 2', dayOfWeek: DayOfWeek.FRIDAY, startTime: '08:00', endTime: '09:00', subjectName: 'Social Studies', teacherName: 'Abena Boateng', room: 'Block B · Rm 2' },
    { className: 'JHS 2', dayOfWeek: DayOfWeek.FRIDAY, startTime: '09:15', endTime: '10:15', subjectName: 'Mathematics', teacherName: 'Esi Addo', room: 'Block B · Rm 2' },
  ];

  for (const slot of timetableSeed) {
    await prisma.timetableSlot.upsert({
      where: {
        schoolId_className_dayOfWeek_startTime: {
          schoolId: school.id,
          className: slot.className,
          dayOfWeek: slot.dayOfWeek,
          startTime: slot.startTime,
        },
      },
      update: {},
      create: {
        schoolId: school.id,
        ...slot,
      },
    });
  }

  const existingAssignmentCount = await prisma.assignment.count({ where: { schoolId: school.id } });
  if (existingAssignmentCount === 0) {
    await prisma.assignment.createMany({
      data: [
        {
          schoolId: school.id,
          title: 'Linear Equations & Word Problems Set 4',
          subject: 'Mathematics',
          className: 'JHS 2',
          term: 'Term 1',
          description: 'Solve questions 1–10 on simultaneous equations and show all working clearly.',
          dueDate: new Date('2026-12-30T17:00:00.000Z'),
          maxScore: 20,
          status: AssignmentStatus.OPEN,
          createdByUserId: teacherUser.id,
        },
        {
          schoolId: school.id,
          title: 'Photosynthesis & Plant Transport Lab Summary',
          subject: 'Integrated Science',
          className: 'JHS 2',
          term: 'Term 1',
          description: 'Write a 300-word summary explaining xylem and phloem transport with diagrams.',
          dueDate: new Date('2027-01-05T17:00:00.000Z'),
          maxScore: 25,
          status: AssignmentStatus.OPEN,
          createdByUserId: teacherUser.id,
        },
      ],
    });
  }

  console.log(`Seeded Adom Academy (${school.institutionCode}) with 5 role accounts (password: EduPulse@2026).`);
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
