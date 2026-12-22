import { AttendanceStatus, Prisma, Role } from '@prisma/client';
import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import {
  ApiError,
  buildPaginatedResponse,
  handleRoute,
  parseJsonBody,
  parsePagination,
} from '@/lib/http';
import { prisma } from '@/lib/prisma';
import { getScopedStudentIds } from '@/lib/scope';
import { createAttendanceSchema } from '@/lib/validators';

export async function GET(req: NextRequest) {
  return handleRoute(async () => {
    const user = await requireAuth(req, [Role.HEADMASTER, Role.TEACHER, Role.STUDENT, Role.PARENT]);
    const query = parsePagination(req.nextUrl.searchParams);
    const scopedIds = await getScopedStudentIds(user);

    const where: Prisma.AttendanceWhereInput = { schoolId: user.schoolId };
    if (scopedIds !== null) where.studentId = { in: scopedIds };
    if (query.className) where.className = query.className;
    if (query.term) where.term = query.term;
    if (query.status && Object.values(AttendanceStatus).includes(query.status as AttendanceStatus)) {
      where.status = query.status as AttendanceStatus;
    }
    if (query.search) {
      where.OR = [
        { student: { fullName: { contains: query.search, mode: 'insensitive' } } },
        { student: { studentCode: { contains: query.search, mode: 'insensitive' } } },
        { className: { contains: query.search, mode: 'insensitive' } },
      ];
    }

    const [data, total] = await prisma.$transaction([
      prisma.attendance.findMany({
        where,
        include: { student: { select: { id: true, studentCode: true, fullName: true } } },
        orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
        skip: query.skip,
        take: query.pageSize,
      }),
      prisma.attendance.count({ where }),
    ]);

    return NextResponse.json(buildPaginatedResponse(data, total, query.page, query.pageSize));
  });
}

export async function POST(req: NextRequest) {
  return handleRoute(async () => {
    const user = await requireAuth(req, [Role.HEADMASTER, Role.TEACHER]);
    const dto = await parseJsonBody(req, createAttendanceSchema);

    const [student, settings] = await Promise.all([
      prisma.student.findFirst({ where: { id: dto.studentId, schoolId: user.schoolId } }),
      prisma.schoolSettings.findUnique({ where: { schoolId: user.schoolId } }),
    ]);
    if (!student) throw new ApiError(404, 'Student not found in this school.');

    const term = dto.term || settings?.currentTerm || 'Term 1';
    const date = new Date(dto.date);

    const record = await prisma.attendance.upsert({
      where: {
        schoolId_studentId_date: {
          schoolId: user.schoolId,
          studentId: student.id,
          date,
        },
      },
      update: {
        status: dto.status,
        term,
        className: student.className,
        recordedByUserId: user.userId,
      },
      create: {
        schoolId: user.schoolId,
        studentId: student.id,
        className: student.className,
        term,
        date,
        status: dto.status,
        recordedByUserId: user.userId,
      },
      include: { student: { select: { id: true, studentCode: true, fullName: true } } },
    });

    return NextResponse.json(record, { status: 201 });
  });
}
