import { Role } from '@prisma/client';
import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { ApiError, handleRoute, parseJsonBody } from '@/lib/http';
import { prisma } from '@/lib/prisma';
import { updateTeacherSchema } from '@/lib/validators';

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(req: NextRequest, { params }: RouteContext) {
  return handleRoute(async () => {
    const user = await requireAuth(req, [Role.HEADMASTER, Role.TEACHER, Role.BURSAR]);
    const { id } = await params;
    const teacher = await prisma.teacher.findFirst({ where: { id, schoolId: user.schoolId } });
    if (!teacher) throw new ApiError(404, 'Teacher not found.');
    return NextResponse.json(teacher);
  });
}

export async function PATCH(req: NextRequest, { params }: RouteContext) {
  return handleRoute(async () => {
    const user = await requireAuth(req, [Role.HEADMASTER]);
    const { id } = await params;
    const dto = await parseJsonBody(req, updateTeacherSchema);

    const existing = await prisma.teacher.findFirst({ where: { id, schoolId: user.schoolId } });
    if (!existing) throw new ApiError(404, 'Teacher not found.');

    const updated = await prisma.teacher.update({ where: { id }, data: dto });
    return NextResponse.json(updated);
  });
}

export async function DELETE(req: NextRequest, { params }: RouteContext) {
  return handleRoute(async () => {
    const user = await requireAuth(req, [Role.HEADMASTER]);
    const { id } = await params;
    const existing = await prisma.teacher.findFirst({ where: { id, schoolId: user.schoolId } });
    if (!existing) throw new ApiError(404, 'Teacher not found.');
    await prisma.teacher.delete({ where: { id } });
    return NextResponse.json({ deleted: true, id });
  });
}
