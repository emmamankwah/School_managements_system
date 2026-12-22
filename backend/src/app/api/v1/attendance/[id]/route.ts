import { Role } from '@prisma/client';
import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { ApiError, handleRoute, parseJsonBody } from '@/lib/http';
import { prisma } from '@/lib/prisma';
import { updateAttendanceSchema } from '@/lib/validators';

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(req: NextRequest, { params }: RouteContext) {
  return handleRoute(async () => {
    const user = await requireAuth(req, [Role.HEADMASTER, Role.TEACHER]);
    const { id } = await params;
    const dto = await parseJsonBody(req, updateAttendanceSchema);

    const existing = await prisma.attendance.findFirst({ where: { id, schoolId: user.schoolId } });
    if (!existing) throw new ApiError(404, 'Attendance record not found.');

    const updated = await prisma.attendance.update({
      where: { id },
      data: {
        ...(dto.status !== undefined && { status: dto.status }),
        ...(dto.term !== undefined && { term: dto.term }),
        ...(dto.date !== undefined && { date: new Date(dto.date) }),
        recordedByUserId: user.userId,
      },
      include: { student: { select: { id: true, studentCode: true, fullName: true } } },
    });
    return NextResponse.json(updated);
  });
}

export async function DELETE(req: NextRequest, { params }: RouteContext) {
  return handleRoute(async () => {
    const user = await requireAuth(req, [Role.HEADMASTER, Role.TEACHER]);
    const { id } = await params;
    const existing = await prisma.attendance.findFirst({ where: { id, schoolId: user.schoolId } });
    if (!existing) throw new ApiError(404, 'Attendance record not found.');
    await prisma.attendance.delete({ where: { id } });
    return NextResponse.json({ deleted: true, id });
  });
}
