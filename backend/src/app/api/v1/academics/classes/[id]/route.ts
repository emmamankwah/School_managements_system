import { Role } from '@prisma/client';
import { NextRequest, NextResponse } from 'next/server';
import { NO_STORE_HEADERS, requireAuth } from '@/lib/auth';
import { ApiError, handleRoute, parseJsonBody } from '@/lib/http';
import { prisma } from '@/lib/prisma';
import { updateClassroomSchema } from '@/lib/validators';

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function PATCH(req: NextRequest, context: RouteContext) {
  return handleRoute(async () => {
    const user = await requireAuth(req, [Role.HEADMASTER]);
    const { id } = await context.params;
    const dto = await parseJsonBody(req, updateClassroomSchema);

    const existing = await prisma.classroom.findFirst({
      where: { id, schoolId: user.schoolId },
    });
    if (!existing) throw new ApiError(404, 'Classroom not found.');

    const updated = await prisma.classroom.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name } : {}),
        ...(dto.level !== undefined ? { level: dto.level } : {}),
        ...(dto.room !== undefined ? { room: dto.room } : {}),
        ...(dto.capacity !== undefined ? { capacity: dto.capacity } : {}),
        ...(dto.classTeacherName !== undefined ? { classTeacherName: dto.classTeacherName } : {}),
        ...(dto.academicYear !== undefined ? { academicYear: dto.academicYear } : {}),
      },
    });

    return NextResponse.json(updated, { headers: NO_STORE_HEADERS });
  });
}

export async function DELETE(req: NextRequest, context: RouteContext) {
  return handleRoute(async () => {
    const user = await requireAuth(req, [Role.HEADMASTER]);
    const { id } = await context.params;

    const existing = await prisma.classroom.findFirst({
      where: { id, schoolId: user.schoolId },
      select: { id: true },
    });
    if (!existing) throw new ApiError(404, 'Classroom not found.');

    await prisma.classroom.delete({ where: { id } });
    return NextResponse.json({ deleted: true, id }, { headers: NO_STORE_HEADERS });
  });
}
