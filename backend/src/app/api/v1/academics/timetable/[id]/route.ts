import { Role } from '@prisma/client';
import { NextRequest, NextResponse } from 'next/server';
import { NO_STORE_HEADERS, requireAuth } from '@/lib/auth';
import { ApiError, handleRoute } from '@/lib/http';
import { prisma } from '@/lib/prisma';

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function DELETE(req: NextRequest, context: RouteContext) {
  return handleRoute(async () => {
    const user = await requireAuth(req, [Role.HEADMASTER, Role.TEACHER]);
    const { id } = await context.params;

    const existing = await prisma.timetableSlot.findFirst({
      where: { id, schoolId: user.schoolId },
      select: { id: true },
    });
    if (!existing) throw new ApiError(404, 'Timetable slot not found.');

    await prisma.timetableSlot.delete({ where: { id } });
    return NextResponse.json({ deleted: true, id }, { headers: NO_STORE_HEADERS });
  });
}
