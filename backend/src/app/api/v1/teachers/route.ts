import { Prisma, RecordStatus, Role } from '@prisma/client';
import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { generateCode } from '@/lib/domain';
import { buildPaginatedResponse, handleRoute, parseJsonBody, parsePagination } from '@/lib/http';
import { prisma } from '@/lib/prisma';
import { createTeacherSchema } from '@/lib/validators';

export async function GET(req: NextRequest) {
  return handleRoute(async () => {
    const user = await requireAuth(req, [Role.HEADMASTER, Role.TEACHER, Role.BURSAR]);
    const query = parsePagination(req.nextUrl.searchParams);

    const where: Prisma.TeacherWhereInput = { schoolId: user.schoolId };
    if (query.className) where.className = query.className;
    if (query.status && Object.values(RecordStatus).includes(query.status as RecordStatus)) {
      where.status = query.status as RecordStatus;
    }
    if (query.search) {
      where.OR = [
        { teacherCode: { contains: query.search, mode: 'insensitive' } },
        { fullName: { contains: query.search, mode: 'insensitive' } },
        { subject: { contains: query.search, mode: 'insensitive' } },
        { className: { contains: query.search, mode: 'insensitive' } },
      ];
    }

    const [data, total] = await prisma.$transaction([
      prisma.teacher.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: query.skip,
        take: query.pageSize,
      }),
      prisma.teacher.count({ where }),
    ]);

    return NextResponse.json(buildPaginatedResponse(data, total, query.page, query.pageSize));
  });
}

export async function POST(req: NextRequest) {
  return handleRoute(async () => {
    const user = await requireAuth(req, [Role.HEADMASTER]);
    const dto = await parseJsonBody(req, createTeacherSchema);

    const teacher = await prisma.teacher.create({
      data: {
        schoolId: user.schoolId,
        teacherCode: dto.teacherCode || generateCode('T'),
        fullName: dto.fullName,
        subject: dto.subject,
        className: dto.className,
        phone: dto.phone,
        status: dto.status ?? RecordStatus.ACTIVE,
      },
    });
    return NextResponse.json(teacher, { status: 201 });
  });
}
