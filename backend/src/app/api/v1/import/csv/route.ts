import { RecordStatus, Role } from '@prisma/client';
import { NextRequest, NextResponse } from 'next/server';
import { assertRole, NO_STORE_HEADERS, requireAuth } from '@/lib/auth';
import { parseCsvObjects, pickCsvField } from '@/lib/csv';
import { computeResultMetrics, DEFAULT_GRADE_THRESHOLDS, generateCode } from '@/lib/domain';
import { ApiError, handleRoute } from '@/lib/http';
import { prisma } from '@/lib/prisma';

type ImportTarget = 'students' | 'teachers' | 'results';

interface RowError {
  row: number;
  message: string;
}

const MAX_CSV_BYTES = 2 * 1024 * 1024; // 2 MB
const MAX_IMPORT_ROWS = 1000;

function parseRecordStatus(raw: string): RecordStatus {
  const normalized = raw.trim().toUpperCase();
  if (Object.values(RecordStatus).includes(normalized as RecordStatus)) {
    return normalized as RecordStatus;
  }
  return RecordStatus.ACTIVE;
}

export async function POST(req: NextRequest) {
  return handleRoute(async () => {
    const user = await requireAuth(req, [Role.HEADMASTER, Role.TEACHER]);

    let targetRaw = '';
    let csvText = '';
    let dryRun = false;

    const contentType = req.headers.get('content-type') || '';
    if (contentType.includes('multipart/form-data')) {
      const form = await req.formData();
      targetRaw = String(form.get('target') || '').trim().toLowerCase();
      dryRun = String(form.get('dryRun') || '').trim().toLowerCase() === 'true';
      const fileEntry = form.get('file');
      if (fileEntry instanceof File) {
        if (fileEntry.size > MAX_CSV_BYTES) {
          throw new ApiError(413, 'CSV file exceeds maximum size of 2 MB.');
        }
        csvText = await fileEntry.text();
      } else {
        csvText = String(form.get('csvText') || '');
      }
    } else {
      const body = (await req.json().catch(() => null)) as {
        target?: string;
        csvText?: string;
        dryRun?: boolean;
      } | null;
      if (!body) throw new ApiError(400, 'Invalid JSON body.');
      targetRaw = String(body.target || '').trim().toLowerCase();
      csvText = String(body.csvText || '');
      dryRun = Boolean(body.dryRun);
    }

    if (!['students', 'teachers', 'results'].includes(targetRaw)) {
      throw new ApiError(400, 'Import target must be one of: students, teachers, results.');
    }
    const target = targetRaw as ImportTarget;

    if (target === 'students' || target === 'teachers') {
      assertRole(user, [Role.HEADMASTER]);
    }

    if (!csvText.trim()) {
      throw new ApiError(400, 'CSV content is empty.');
    }
    if (Buffer.byteLength(csvText, 'utf8') > MAX_CSV_BYTES) {
      throw new ApiError(413, 'CSV payload exceeds maximum size of 2 MB.');
    }

    const { rows } = parseCsvObjects(csvText);
    if (rows.length === 0) {
      throw new ApiError(400, 'CSV must include a header row and at least one data row.');
    }
    if (rows.length > MAX_IMPORT_ROWS) {
      throw new ApiError(400, `CSV cannot exceed ${MAX_IMPORT_ROWS} rows per import.`);
    }

    const errors: RowError[] = [];

    if (target === 'students') {
      const prepared: Array<{
        studentCode: string;
        fullName: string;
        className: string;
        guardianName: string;
        guardianPhone: string;
        status: RecordStatus;
      }> = [];

      for (const { rowNumber, values } of rows) {
        const studentCode =
          pickCsvField(values, ['student_code', 'studentcode', 'student_id', 'id', 'code']) ||
          generateCode('EP');
        const fullName = pickCsvField(values, ['full_name', 'fullname', 'name', 'student_name']);
        const className = pickCsvField(values, ['class_name', 'classname', 'class', 'form']);
        const guardianName = pickCsvField(values, ['guardian_name', 'guardianname', 'guardian', 'parent']);
        const guardianPhone = pickCsvField(values, ['guardian_phone', 'guardianphone', 'phone', 'contact']);
        const status = parseRecordStatus(pickCsvField(values, ['status']) || 'ACTIVE');

        if (!fullName || !className || !guardianName || !guardianPhone) {
          errors.push({
            row: rowNumber,
            message: 'Missing required fields (fullName, className, guardianName, guardianPhone).',
          });
          continue;
        }
        prepared.push({ studentCode, fullName, className, guardianName, guardianPhone, status });
      }

      if (dryRun) {
        return NextResponse.json(
          {
            dryRun: true,
            target,
            totalRows: rows.length,
            validCount: prepared.length,
            errorCount: errors.length,
            errors: errors.slice(0, 50),
            preview: prepared.slice(0, 10),
          },
          { headers: NO_STORE_HEADERS },
        );
      }

      if (prepared.length === 0) {
        throw new ApiError(400, 'No valid student rows found to import.', { errors });
      }

      await prisma.$transaction(async (tx) => {
        for (const row of prepared) {
          await tx.student.upsert({
            where: { schoolId_studentCode: { schoolId: user.schoolId, studentCode: row.studentCode } },
            update: {
              fullName: row.fullName,
              className: row.className,
              guardianName: row.guardianName,
              guardianPhone: row.guardianPhone,
              status: row.status,
            },
            create: {
              schoolId: user.schoolId,
              ...row,
            },
          });
        }
        await tx.settingsAuditLog.create({
          data: {
            schoolId: user.schoolId,
            actorUserId: user.userId,
            actorName: user.fullName,
            actorRole: user.role,
            section: 'onboarding',
            summary: `Imported ${prepared.length} student(s) via CSV`,
            changesJson: [{ field: 'csv_import_students', from: '0', to: String(prepared.length) }],
          },
        });
      });

      return NextResponse.json(
        {
          dryRun: false,
          target,
          importedCount: prepared.length,
          errorCount: errors.length,
          errors: errors.slice(0, 50),
        },
        { status: 201, headers: NO_STORE_HEADERS },
      );
    }

    if (target === 'teachers') {
      const prepared: Array<{
        teacherCode: string;
        fullName: string;
        subject: string;
        className: string;
        phone: string;
        status: RecordStatus;
      }> = [];

      for (const { rowNumber, values } of rows) {
        const teacherCode =
          pickCsvField(values, ['teacher_code', 'teachercode', 'teacher_id', 'id', 'code']) ||
          generateCode('TCH');
        const fullName = pickCsvField(values, ['full_name', 'fullname', 'name', 'teacher_name']);
        const subject = pickCsvField(values, ['subject', 'subjects', 'department']);
        const className = pickCsvField(values, ['class_name', 'classname', 'class', 'form']);
        const phone = pickCsvField(values, ['phone', 'contact', 'telephone']);
        const status = parseRecordStatus(pickCsvField(values, ['status']) || 'ACTIVE');

        if (!fullName || !subject || !className || !phone) {
          errors.push({
            row: rowNumber,
            message: 'Missing required fields (fullName, subject, className, phone).',
          });
          continue;
        }
        prepared.push({ teacherCode, fullName, subject, className, phone, status });
      }

      if (dryRun) {
        return NextResponse.json(
          {
            dryRun: true,
            target,
            totalRows: rows.length,
            validCount: prepared.length,
            errorCount: errors.length,
            errors: errors.slice(0, 50),
            preview: prepared.slice(0, 10),
          },
          { headers: NO_STORE_HEADERS },
        );
      }

      if (prepared.length === 0) {
        throw new ApiError(400, 'No valid teacher rows found to import.', { errors });
      }

      await prisma.$transaction(async (tx) => {
        for (const row of prepared) {
          await tx.teacher.upsert({
            where: { schoolId_teacherCode: { schoolId: user.schoolId, teacherCode: row.teacherCode } },
            update: {
              fullName: row.fullName,
              subject: row.subject,
              className: row.className,
              phone: row.phone,
              status: row.status,
            },
            create: {
              schoolId: user.schoolId,
              ...row,
            },
          });
        }
        await tx.settingsAuditLog.create({
          data: {
            schoolId: user.schoolId,
            actorUserId: user.userId,
            actorName: user.fullName,
            actorRole: user.role,
            section: 'onboarding',
            summary: `Imported ${prepared.length} teacher(s) via CSV`,
            changesJson: [{ field: 'csv_import_teachers', from: '0', to: String(prepared.length) }],
          },
        });
      });

      return NextResponse.json(
        {
          dryRun: false,
          target,
          importedCount: prepared.length,
          errorCount: errors.length,
          errors: errors.slice(0, 50),
        },
        { status: 201, headers: NO_STORE_HEADERS },
      );
    }

    // target === 'results'
    const [settings, students] = await Promise.all([
      prisma.schoolSettings.findUnique({ where: { schoolId: user.schoolId } }),
      prisma.student.findMany({
        where: { schoolId: user.schoolId },
        select: { id: true, studentCode: true, fullName: true, className: true },
      }),
    ]);

    const defaultTerm = settings?.currentTerm ?? 'Term 1';
    const caWeight = settings?.caWeight ?? 40;
    const examWeight = settings?.examWeight ?? 60;
    const thresholds = settings
      ? {
          gradeAThreshold: settings.gradeAThreshold,
          gradeBThreshold: settings.gradeBThreshold,
          gradeCThreshold: settings.gradeCThreshold,
          gradeDThreshold: settings.gradeDThreshold,
        }
      : DEFAULT_GRADE_THRESHOLDS;

    const byCode = new Map(students.map((s) => [s.studentCode.toLowerCase(), s]));
    const byName = new Map(students.map((s) => [s.fullName.trim().toLowerCase(), s]));

    const preparedResults: Array<{
      studentId: string;
      studentCode: string;
      studentName: string;
      className: string;
      term: string;
      subject: string;
      caScore: number;
      examScore: number;
      totalScore: number;
      grade: ReturnType<typeof computeResultMetrics>['grade'];
    }> = [];

    for (const { rowNumber, values } of rows) {
      const code = pickCsvField(values, ['student_code', 'studentcode', 'student_id', 'id']);
      const name = pickCsvField(values, ['full_name', 'fullname', 'name', 'student_name']);
      const subject = pickCsvField(values, ['subject', 'course']);
      const term = pickCsvField(values, ['term']) || defaultTerm;
      const caRaw = pickCsvField(values, ['ca_score', 'cascore', 'ca', 'class_score']);
      const examRaw = pickCsvField(values, ['exam_score', 'examscore', 'exam']);

      const student =
        (code ? byCode.get(code.toLowerCase()) : undefined) ??
        (name ? byName.get(name.toLowerCase()) : undefined);

      if (!student) {
        errors.push({
          row: rowNumber,
          message: `Student not found (${code || name || 'missing identifier'}). Import students first.`,
        });
        continue;
      }

      const caNum = Number(caRaw);
      const examNum = Number(examRaw);
      if (!subject || !Number.isFinite(caNum) || !Number.isFinite(examNum)) {
        errors.push({
          row: rowNumber,
          message: 'Missing or invalid subject, caScore, or examScore.',
        });
        continue;
      }

      const metrics = computeResultMetrics(caNum, examNum, caWeight, examWeight, thresholds);
      preparedResults.push({
        studentId: student.id,
        studentCode: student.studentCode,
        studentName: student.fullName,
        className: student.className,
        term,
        subject,
        ...metrics,
      });
    }

    if (dryRun) {
      return NextResponse.json(
        {
          dryRun: true,
          target,
          totalRows: rows.length,
          validCount: preparedResults.length,
          errorCount: errors.length,
          errors: errors.slice(0, 50),
          preview: preparedResults.slice(0, 10),
        },
        { headers: NO_STORE_HEADERS },
      );
    }

    if (preparedResults.length === 0) {
      throw new ApiError(400, 'No valid result rows found to import.', { errors });
    }

    await prisma.$transaction(async (tx) => {
      for (const row of preparedResults) {
        await tx.result.upsert({
          where: {
            schoolId_studentId_term_subject: {
              schoolId: user.schoolId,
              studentId: row.studentId,
              term: row.term,
              subject: row.subject,
            },
          },
          update: {
            className: row.className,
            caScore: row.caScore,
            examScore: row.examScore,
            totalScore: row.totalScore,
            grade: row.grade,
            recordedByUserId: user.userId,
          },
          create: {
            schoolId: user.schoolId,
            studentId: row.studentId,
            className: row.className,
            term: row.term,
            subject: row.subject,
            caScore: row.caScore,
            examScore: row.examScore,
            totalScore: row.totalScore,
            grade: row.grade,
            recordedByUserId: user.userId,
          },
        });
      }
      await tx.settingsAuditLog.create({
        data: {
          schoolId: user.schoolId,
          actorUserId: user.userId,
          actorName: user.fullName,
          actorRole: user.role,
          section: 'onboarding',
          summary: `Imported ${preparedResults.length} exam result(s) via CSV`,
          changesJson: [
            { field: 'csv_import_results', from: '0', to: String(preparedResults.length) },
          ],
        },
      });
    });

    return NextResponse.json(
      {
        dryRun: false,
        target,
        importedCount: preparedResults.length,
        errorCount: errors.length,
        errors: errors.slice(0, 50),
      },
      { status: 201, headers: NO_STORE_HEADERS },
    );
  });
}
