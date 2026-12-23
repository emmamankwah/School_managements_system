import { DayOfWeek, Role } from '@prisma/client';
import { NextRequest, NextResponse } from 'next/server';
import { NO_STORE_HEADERS, requireAuth } from '@/lib/auth';
import { ApiError, handleRoute, parseJsonBody } from '@/lib/http';
import { prisma } from '@/lib/prisma';
import { createTimetableSlotSchema } from '@/lib/validators';

const DAY_ORDER: Record<DayOfWeek, number> = {
  MONDAY: 1,
  TUESDAY: 2,
  WEDNESDAY: 3,
  THURSDAY: 4,
  FRIDAY: 5,
};

export async function GET(req: NextRequest) {
  return handleRoute(async () => {
    const user = await requireAuth(req);
    const className = req.nextUrl.searchParams.get('className')?.trim() || undefined;

    const slots = await prisma.timetableSlot.findMany({
      where: {
        schoolId: user.schoolId,
        ...(className ? { className } : {}),
      },
      orderBy: [{ startTime: 'asc' }],
    });

    slots.sort((a, b) => {
      const dayDiff = DAY_ORDER[a.dayOfWeek] - DAY_ORDER[b.dayOfWeek];
      if (dayDiff !== 0) return dayDiff;
      return a.startTime.localeCompare(b.startTime);
    });

    return NextResponse.json({ data: slots }, { headers: NO_STORE_HEADERS });
  });
}

export async function POST(req: NextRequest) {
  return handleRoute(async () => {
    const user = await requireAuth(req, [Role.HEADMASTER, Role.TEACHER]);
    const dto = await parseJsonBody(req, createTimetableSlotSchema);

    if (dto.endTime <= dto.startTime) {
      throw new ApiError(400, 'End time must be later than start time.');
    }

    const created = await prisma.timetableSlot.create({
      data: {
        schoolId: user.schoolId,
        className: dto.className,
        dayOfWeek: dto.dayOfWeek,
        startTime: dto.startTime,
        endTime: dto.endTime,
        subjectName: dto.subjectName,
        teacherName: dto.teacherName,
        room: dto.room,
      },
    });

    return NextResponse.json(created, { status: 201, headers: NO_STORE_HEADERS });
  });
}
