import { Role } from '@prisma/client';
import { NextRequest, NextResponse } from 'next/server';
import { NO_STORE_HEADERS, requireAuth } from '@/lib/auth';
import { ApiError, handleRoute, parseJsonBody } from '@/lib/http';
import { prisma } from '@/lib/prisma';
import { updateAssignmentSchema } from '@/lib/validators';

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function PATCH(req: NextRequest, context: RouteContext) {
  return handleRoute(async () => {
    const user = await requireAuth(req, [Role.HEADMASTER, Role.TEACHER]);
    const { id } = await context.params;
    const dto = await parseJsonBody(req, updateAssignmentSchema);

    const existing = await prisma.assignment.findFirst({
      where: { id, schoolId: user.schoolId },
    });
    if (!existing) throw new ApiError(404, 'Assignment not found.');

    const updated = await prisma.assignment.update({
      where: { id },
      data: {
        ...(dto.title !== undefined ? { title: dto.title } : {}),
        ...(dto.subject !== undefined ? { subject: dto.subject } : {}),
        ...(dto.className !== undefined ? { className: dto.className } : {}),
        ...(dto.term !== undefined ? { term: dto.term } : {}),
        ...(dto.description !== undefined ? { description: dto.description } : {}),
        ...(dto.dueDate !== undefined ? { dueDate: new Date(dto.dueDate) } : {}),
        ...(dto.maxScore !== undefined ? { maxScore: dto.maxScore } : {}),
        ...(dto.attachmentUrl !== undefined ? { attachmentUrl: dto.attachmentUrl || null } : {}),
        ...(dto.status !== undefined ? { status: dto.status } : {}),
      },
      include: {
        createdBy: { select: { id: true, fullName: true } },
        _count: { select: { submissions: true } },
      },
    });

    return NextResponse.json(updated, { headers: NO_STORE_HEADERS });
  });
}

export async function DELETE(req: NextRequest, context: RouteContext) {
  return handleRoute(async () => {
    const user = await requireAuth(req, [Role.HEADMASTER, Role.TEACHER]);
    const { id } = await context.params;

    const existing = await prisma.assignment.findFirst({
      where: { id, schoolId: user.schoolId },
      select: { id: true },
    });
    if (!existing) throw new ApiError(404, 'Assignment not found.');

    await prisma.assignment.delete({ where: { id } });
    return NextResponse.json({ deleted: true, id }, { headers: NO_STORE_HEADERS });
  });
}
