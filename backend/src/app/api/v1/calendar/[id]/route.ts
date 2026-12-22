import { Role } from '@prisma/client';
import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { ApiError, handleRoute, parseJsonBody } from '@/lib/http';
import { prisma } from '@/lib/prisma';
import { updateCalendarEventSchema } from '@/lib/validators';

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(req: NextRequest, { params }: RouteContext) {
  return handleRoute(async () => {
    const user = await requireAuth(req, [Role.HEADMASTER, Role.TEACHER]);
    const { id } = await params;
    const dto = await parseJsonBody(req, updateCalendarEventSchema);

    const existing = await prisma.calendarEvent.findFirst({ where: { id, schoolId: user.schoolId } });
    if (!existing) throw new ApiError(404, 'Calendar event not found.');

    const updated = await prisma.calendarEvent.update({
      where: { id },
      data: {
        ...(dto.title !== undefined && { title: dto.title }),
        ...(dto.eventDate !== undefined && { eventDate: new Date(dto.eventDate) }),
        ...(dto.type !== undefined && { type: dto.type }),
        ...(dto.audience !== undefined && { audience: dto.audience }),
      },
    });
    return NextResponse.json(updated);
  });
}

export async function DELETE(req: NextRequest, { params }: RouteContext) {
  return handleRoute(async () => {
    const user = await requireAuth(req, [Role.HEADMASTER]);
    const { id } = await params;
    const existing = await prisma.calendarEvent.findFirst({ where: { id, schoolId: user.schoolId } });
    if (!existing) throw new ApiError(404, 'Calendar event not found.');
    await prisma.calendarEvent.delete({ where: { id } });
    return NextResponse.json({ deleted: true, id });
  });
}
