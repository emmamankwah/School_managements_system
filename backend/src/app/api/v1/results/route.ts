import { GradeLetter, Prisma, Role } from '@prisma/client';
import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { computeResultMetrics, DEFAULT_GRADE_THRESHOLDS } from '@/lib/domain';
import {
  ApiError,
  buildPaginatedResponse,
  handleRoute,
  parseJsonBody,
  parsePagination,
} from '@/lib/http';
import { prisma } from '@/lib/prisma';
import { getScopedStudentIds } from '@/lib/scope';
import { createResultSchema } from '@/lib/validators';

export async function GET(req: NextRequest) {
  return handleRoute(async () => {
    const user = await requireAuth(req, [Role.HEADMASTER, Role.TEACHER, Role.STUDENT, Role.PARENT]);
    const query = parsePagination(req.nextUrl.searchParams);
    const scopedIds = await getScopedStudentIds(user);

    const where: Prisma.ResultWhereInput = { schoolId: user.schoolId };
    if (scopedIds !== null) where.studentId = { in: scopedIds };
    if (query.className) where.className = query.className;
    if (query.term) where.term = query.term;
    if (query.status && Object.values(GradeLetter).includes(query.status as GradeLetter)) {
      where.grade = query.status as GradeLetter;
    }
    if (query.search) {
      where.OR = [
        { subject: { contains: query.search, mode: 'insensitive' } },
        { student: { fullName: { contains: query.search, mode: 'insensitive' } } },
        { student: { studentCode: { contains: query.search, mode: 'insensitive' } } },
      ];
    }

    const [data, total] = await prisma.$transaction([
      prisma.result.findMany({
        where,
        include: { student: { select: { id: true, studentCode: true, fullName: true } } },
        orderBy: { createdAt: 'desc' },
        skip: query.skip,
        take: query.pageSize,
      }),
      prisma.result.count({ where }),
    ]);

    return NextResponse.json(buildPaginatedResponse(data, total, query.page, query.pageSize));
  });
}

export async function POST(req: NextRequest) {
  return handleRoute(async () => {
    const user = await requireAuth(req, [Role.HEADMASTER, Role.TEACHER]);
    const dto = await parseJsonBody(req, createResultSchema);

    const [student, settings] = await Promise.all([
      prisma.student.findFirst({ where: { id: dto.studentId, schoolId: user.schoolId } }),
      prisma.schoolSettings.findUnique({ where: { schoolId: user.schoolId } }),
    ]);
    if (!student) throw new ApiError(404, 'Student not found in this school.');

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

    const metrics = computeResultMetrics(dto.caScore, dto.examScore, caWeight, examWeight, thresholds);
    const term = dto.term || settings?.currentTerm || 'Term 1';

    const record = await prisma.result.upsert({
      where: {
        schoolId_studentId_term_subject: {
          schoolId: user.schoolId,
          studentId: student.id,
          term,
          subject: dto.subject,
        },
      },
      update: {
        className: student.className,
        ...metrics,
        recordedByUserId: user.userId,
      },
      create: {
        schoolId: user.schoolId,
        studentId: student.id,
        className: student.className,
        term,
        subject: dto.subject,
        ...metrics,
        recordedByUserId: user.userId,
      },
      include: { student: { select: { id: true, studentCode: true, fullName: true } } },
    });

    return NextResponse.json(record, { status: 201 });
  });
}
