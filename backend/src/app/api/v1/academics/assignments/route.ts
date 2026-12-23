import { AssignmentStatus, Prisma, Role } from '@prisma/client';
import { NextRequest, NextResponse } from 'next/server';
import { NO_STORE_HEADERS, requireAuth } from '@/lib/auth';
import { handleRoute, parseJsonBody } from '@/lib/http';
import { prisma } from '@/lib/prisma';
import { createAssignmentSchema } from '@/lib/validators';

export async function GET(req: NextRequest) {
  return handleRoute(async () => {
    const user = await requireAuth(req, [Role.HEADMASTER, Role.TEACHER, Role.STUDENT, Role.PARENT]);
    const classNameParam = req.nextUrl.searchParams.get('className')?.trim() || undefined;
    const statusParam = req.nextUrl.searchParams.get('status')?.trim().toUpperCase();

    const where: Prisma.AssignmentWhereInput = { schoolId: user.schoolId };

    let studentScopeIds: string[] | null = null;
    if (user.role === Role.STUDENT) {
      const own = await prisma.student.findFirst({
        where: { schoolId: user.schoolId, userId: user.userId },
        select: { id: true, className: true },
      });
      if (!own) {
        return NextResponse.json({ data: [] }, { headers: NO_STORE_HEADERS });
      }
      studentScopeIds = [own.id];
      where.className = own.className;
      where.status = { not: AssignmentStatus.DRAFT };
    } else if (user.role === Role.PARENT) {
      const links = await prisma.guardianStudent.findMany({
        where: { guardianUserId: user.userId, student: { schoolId: user.schoolId } },
        select: { student: { select: { id: true, className: true } } },
      });
      if (links.length === 0) {
        return NextResponse.json({ data: [] }, { headers: NO_STORE_HEADERS });
      }
      studentScopeIds = links.map((l) => l.student.id);
      where.className = { in: Array.from(new Set(links.map((l) => l.student.className))) };
      where.status = { not: AssignmentStatus.DRAFT };
    } else {
      if (classNameParam) where.className = classNameParam;
      if (statusParam && Object.values(AssignmentStatus).includes(statusParam as AssignmentStatus)) {
        where.status = statusParam as AssignmentStatus;
      }
    }

    const assignments = await prisma.assignment.findMany({
      where,
      orderBy: [{ dueDate: 'asc' }, { createdAt: 'desc' }],
      include: {
        createdBy: { select: { id: true, fullName: true } },
        _count: { select: { submissions: true } },
        submissions:
          studentScopeIds !== null
            ? {
                where: { studentId: { in: studentScopeIds } },
                include: {
                  student: { select: { id: true, studentCode: true, fullName: true } },
                },
              }
            : false,
      },
    });

    return NextResponse.json({ data: assignments }, { headers: NO_STORE_HEADERS });
  });
}

export async function POST(req: NextRequest) {
  return handleRoute(async () => {
    const user = await requireAuth(req, [Role.HEADMASTER, Role.TEACHER]);
    const dto = await parseJsonBody(req, createAssignmentSchema);

    const settings = await prisma.schoolSettings.findUnique({
      where: { schoolId: user.schoolId },
      select: { currentTerm: true },
    });

    const created = await prisma.assignment.create({
      data: {
        schoolId: user.schoolId,
        title: dto.title,
        subject: dto.subject,
        className: dto.className,
        term: dto.term || settings?.currentTerm || 'Term 1',
        description: dto.description,
        dueDate: new Date(dto.dueDate),
        maxScore: dto.maxScore,
        attachmentUrl: dto.attachmentUrl || null,
        status: dto.status,
        createdByUserId: user.userId,
      },
      include: {
        createdBy: { select: { id: true, fullName: true } },
        _count: { select: { submissions: true } },
      },
    });

    return NextResponse.json(created, { status: 201, headers: NO_STORE_HEADERS });
  });
}
