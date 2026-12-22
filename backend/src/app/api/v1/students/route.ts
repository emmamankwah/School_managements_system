import { Prisma, RecordStatus, Role } from '@prisma/client';
import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { generateCode } from '@/lib/domain';
import { buildPaginatedResponse, handleRoute, parseJsonBody, parsePagination } from '@/lib/http';
import { prisma } from '@/lib/prisma';
import { getScopedStudentIds } from '@/lib/scope';
import { createStudentSchema } from '@/lib/validators';

export async function GET(req: NextRequest) {
  return handleRoute(async () => {
    const user = await requireAuth(req, [
      Role.HEADMASTER,
      Role.TEACHER,
      Role.BURSAR,
      Role.STUDENT,
      Role.PARENT,
    ]);
    const query = parsePagination(req.nextUrl.searchParams);
    const scopedIds = await getScopedStudentIds(user);

    const where: Prisma.StudentWhereInput = { schoolId: user.schoolId };
    if (scopedIds !== null) where.id = { in: scopedIds };
    if (query.className) where.className = query.className;
    if (query.status && Object.values(RecordStatus).includes(query.status as RecordStatus)) {
      where.status = query.status as RecordStatus;
    }
    if (query.search) {
      where.OR = [
        { studentCode: { contains: query.search, mode: 'insensitive' } },
        { fullName: { contains: query.search, mode: 'insensitive' } },
        { guardianName: { contains: query.search, mode: 'insensitive' } },
        { className: { contains: query.search, mode: 'insensitive' } },
      ];
    }

    const [data, total] = await prisma.$transaction([
      prisma.student.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: query.skip,
        take: query.pageSize,
      }),
      prisma.student.count({ where }),
    ]);

    return NextResponse.json(buildPaginatedResponse(data, total, query.page, query.pageSize));
  });
}

export async function POST(req: NextRequest) {
  return handleRoute(async () => {
    const user = await requireAuth(req, [Role.HEADMASTER, Role.BURSAR]);
    const dto = await parseJsonBody(req, createStudentSchema);

    const student = await prisma.student.create({
      data: {
        schoolId: user.schoolId,
        studentCode: dto.studentCode || generateCode('EP'),
        fullName: dto.fullName,
        className: dto.className,
        guardianName: dto.guardianName,
        guardianPhone: dto.guardianPhone,
        status: dto.status ?? RecordStatus.ACTIVE,
      },
    });

    return NextResponse.json(student, { status: 201 });
  });
}
