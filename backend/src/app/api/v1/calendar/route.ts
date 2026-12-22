import { CalendarEventType, Prisma, Role } from '@prisma/client';
import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { generateCode } from '@/lib/domain';
import { buildPaginatedResponse, handleRoute, parseJsonBody, parsePagination } from '@/lib/http';
import { prisma } from '@/lib/prisma';
import { createCalendarEventSchema } from '@/lib/validators';

export async function GET(req: NextRequest) {
  return handleRoute(async () => {
    const user = await requireAuth(req);
    const query = parsePagination(req.nextUrl.searchParams);

    const where: Prisma.CalendarEventWhereInput = { schoolId: user.schoolId };
    if (query.status && Object.values(CalendarEventType).includes(query.status as CalendarEventType)) {
      where.type = query.status as CalendarEventType;
    }
    if (query.search) {
      where.OR = [
        { code: { contains: query.search, mode: 'insensitive' } },
        { title: { contains: query.search, mode: 'insensitive' } },
        { audience: { contains: query.search, mode: 'insensitive' } },
      ];
    }

    const [data, total] = await prisma.$transaction([
      prisma.calendarEvent.findMany({
        where,
        orderBy: { eventDate: 'asc' },
        skip: query.skip,
        take: query.pageSize,
      }),
      prisma.calendarEvent.count({ where }),
    ]);

    return NextResponse.json(buildPaginatedResponse(data, total, query.page, query.pageSize));
  });
}

export async function POST(req: NextRequest) {
  return handleRoute(async () => {
    const user = await requireAuth(req, [Role.HEADMASTER, Role.TEACHER]);
    const dto = await parseJsonBody(req, createCalendarEventSchema);

    const record = await prisma.calendarEvent.create({
      data: {
        schoolId: user.schoolId,
        code: dto.code || generateCode('EV'),
        title: dto.title,
        eventDate: new Date(dto.eventDate),
        type: dto.type ?? CalendarEventType.ACADEMIC,
        audience: dto.audience,
        createdByUserId: user.userId,
      },
    });
    return NextResponse.json(record, { status: 201 });
  });
}
