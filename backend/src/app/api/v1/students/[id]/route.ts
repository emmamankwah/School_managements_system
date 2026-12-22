import { Role } from '@prisma/client';
import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { ApiError, handleRoute, parseJsonBody } from '@/lib/http';
import { prisma } from '@/lib/prisma';
import { getScopedStudentIds } from '@/lib/scope';
import { updateStudentSchema } from '@/lib/validators';

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(req: NextRequest, { params }: RouteContext) {
  return handleRoute(async () => {
    const user = await requireAuth(req, [
      Role.HEADMASTER,
      Role.TEACHER,
      Role.BURSAR,
      Role.STUDENT,
      Role.PARENT,
    ]);
    const { id } = await params;
    const scopedIds = await getScopedStudentIds(user);
    if (scopedIds !== null && !scopedIds.includes(id)) {
      throw new ApiError(404, 'Student not found.');
    }

    const student = await prisma.student.findFirst({
      where: { id, schoolId: user.schoolId },
    });
    if (!student) throw new ApiError(404, 'Student not found.');
    return NextResponse.json(student);
  });
}

export async function PATCH(req: NextRequest, { params }: RouteContext) {
  return handleRoute(async () => {
    const user = await requireAuth(req, [Role.HEADMASTER, Role.BURSAR]);
    const { id } = await params;
    const dto = await parseJsonBody(req, updateStudentSchema);

    const existing = await prisma.student.findFirst({ where: { id, schoolId: user.schoolId } });
    if (!existing) throw new ApiError(404, 'Student not found.');

    const updated = await prisma.student.update({
      where: { id },
      data: dto,
    });
    return NextResponse.json(updated);
  });
}

export async function DELETE(req: NextRequest, { params }: RouteContext) {
  return handleRoute(async () => {
    const user = await requireAuth(req, [Role.HEADMASTER]);
    const { id } = await params;

    const existing = await prisma.student.findFirst({ where: { id, schoolId: user.schoolId } });
    if (!existing) throw new ApiError(404, 'Student not found.');

    await prisma.student.delete({ where: { id } });
    return NextResponse.json({ deleted: true, id });
  });
}
