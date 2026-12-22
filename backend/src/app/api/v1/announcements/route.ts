import { AnnouncementStatus, Prisma, Role } from '@prisma/client';
import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { generateCode } from '@/lib/domain';
import { buildPaginatedResponse, handleRoute, parseJsonBody, parsePagination } from '@/lib/http';
import { prisma } from '@/lib/prisma';
import { createAnnouncementSchema } from '@/lib/validators';

export async function GET(req: NextRequest) {
  return handleRoute(async () => {
    const user = await requireAuth(req);
    const query = parsePagination(req.nextUrl.searchParams);

    const where: Prisma.AnnouncementWhereInput = { schoolId: user.schoolId };
    if (user.role === Role.STUDENT || user.role === Role.PARENT) {
      where.status = AnnouncementStatus.PUBLISHED;
    } else if (
      query.status &&
      Object.values(AnnouncementStatus).includes(query.status as AnnouncementStatus)
    ) {
      where.status = query.status as AnnouncementStatus;
    }

    if (query.search) {
      where.OR = [
        { code: { contains: query.search, mode: 'insensitive' } },
        { title: { contains: query.search, mode: 'insensitive' } },
        { audience: { contains: query.search, mode: 'insensitive' } },
      ];
    }

    const [data, total] = await prisma.$transaction([
      prisma.announcement.findMany({
        where,
        orderBy: [{ publishedAt: 'desc' }, { createdAt: 'desc' }],
        skip: query.skip,
        take: query.pageSize,
      }),
      prisma.announcement.count({ where }),
    ]);

    return NextResponse.json(buildPaginatedResponse(data, total, query.page, query.pageSize));
  });
}

export async function POST(req: NextRequest) {
  return handleRoute(async () => {
    const user = await requireAuth(req, [Role.HEADMASTER, Role.TEACHER, Role.BURSAR]);
    const dto = await parseJsonBody(req, createAnnouncementSchema);

    const record = await prisma.announcement.create({
      data: {
        schoolId: user.schoolId,
        code: dto.code || generateCode('AN'),
        title: dto.title,
        body: dto.body ?? '',
        audience: dto.audience,
        publishedAt: dto.publishedAt ? new Date(dto.publishedAt) : new Date(),
        status: dto.status ?? AnnouncementStatus.PUBLISHED,
        createdByUserId: user.userId,
      },
    });
    return NextResponse.json(record, { status: 201 });
  });
}
