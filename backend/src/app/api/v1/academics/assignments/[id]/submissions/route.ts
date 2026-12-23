import { AssignmentStatus, Role, SubmissionStatus } from '@prisma/client';
import { NextRequest, NextResponse } from 'next/server';
import { NO_STORE_HEADERS, requireAuth } from '@/lib/auth';
import { ApiError, handleRoute, parseJsonBody } from '@/lib/http';
import { prisma } from '@/lib/prisma';
import { gradeSubmissionSchema, submitAssignmentSchema } from '@/lib/validators';

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(req: NextRequest, context: RouteContext) {
  return handleRoute(async () => {
    const user = await requireAuth(req, [Role.HEADMASTER, Role.TEACHER, Role.STUDENT, Role.PARENT]);
    const { id } = await context.params;

    const assignment = await prisma.assignment.findFirst({
      where: { id, schoolId: user.schoolId },
      select: { id: true, maxScore: true },
    });
    if (!assignment) throw new ApiError(404, 'Assignment not found.');

    let studentFilter: string[] | undefined;
    if (user.role === Role.STUDENT) {
      const own = await prisma.student.findFirst({
        where: { schoolId: user.schoolId, userId: user.userId },
        select: { id: true },
      });
      studentFilter = own ? [own.id] : [];
    } else if (user.role === Role.PARENT) {
      const links = await prisma.guardianStudent.findMany({
        where: { guardianUserId: user.userId, student: { schoolId: user.schoolId } },
        select: { studentId: true },
      });
      studentFilter = links.map((l) => l.studentId);
    }

    const data = await prisma.assignmentSubmission.findMany({
      where: {
        assignmentId: assignment.id,
        ...(studentFilter !== undefined ? { studentId: { in: studentFilter } } : {}),
      },
      orderBy: { submittedAt: 'desc' },
      include: {
        student: { select: { id: true, studentCode: true, fullName: true, className: true } },
      },
    });

    return NextResponse.json({ data }, { headers: NO_STORE_HEADERS });
  });
}

export async function POST(req: NextRequest, context: RouteContext) {
  return handleRoute(async () => {
    const user = await requireAuth(req, [Role.HEADMASTER, Role.TEACHER, Role.STUDENT]);
    const { id } = await context.params;

    const assignment = await prisma.assignment.findFirst({
      where: { id, schoolId: user.schoolId },
    });
    if (!assignment) throw new ApiError(404, 'Assignment not found.');

    // Student submits homework
    if (user.role === Role.STUDENT) {
      if (assignment.status !== AssignmentStatus.OPEN) {
        throw new ApiError(400, 'This assignment is no longer accepting submissions.');
      }
      const student = await prisma.student.findFirst({
        where: { schoolId: user.schoolId, userId: user.userId },
        select: { id: true, className: true },
      });
      if (!student) {
        throw new ApiError(400, 'No student profile is linked to your account.');
      }

      const dto = await parseJsonBody(req, submitAssignmentSchema);
      const now = new Date();
      const status =
        now.getTime() > assignment.dueDate.getTime()
          ? SubmissionStatus.LATE
          : SubmissionStatus.SUBMITTED;

      const saved = await prisma.assignmentSubmission.upsert({
        where: {
          assignmentId_studentId: {
            assignmentId: assignment.id,
            studentId: student.id,
          },
        },
        update: {
          content: dto.content,
          attachmentUrl: dto.attachmentUrl || null,
          status,
          submittedAt: now,
        },
        create: {
          assignmentId: assignment.id,
          studentId: student.id,
          content: dto.content,
          attachmentUrl: dto.attachmentUrl || null,
          status,
          submittedAt: now,
        },
        include: {
          student: { select: { id: true, studentCode: true, fullName: true, className: true } },
        },
      });

      return NextResponse.json(saved, { status: 201, headers: NO_STORE_HEADERS });
    }

    // Teacher / Headmaster grades a student's submission
    const dto = await parseJsonBody(req, gradeSubmissionSchema);
    if (dto.score > assignment.maxScore) {
      throw new ApiError(400, `Score cannot exceed assignment max score (${assignment.maxScore}).`);
    }

    const existing = await prisma.assignmentSubmission.findUnique({
      where: {
        assignmentId_studentId: {
          assignmentId: assignment.id,
          studentId: dto.studentId,
        },
      },
    });
    if (!existing) {
      throw new ApiError(404, 'Student submission not found.');
    }

    const graded = await prisma.assignmentSubmission.update({
      where: { id: existing.id },
      data: {
        score: dto.score,
        feedback: dto.feedback,
        status: SubmissionStatus.GRADED,
        gradedAt: new Date(),
      },
      include: {
        student: { select: { id: true, studentCode: true, fullName: true, className: true } },
      },
    });

    return NextResponse.json(graded, { headers: NO_STORE_HEADERS });
  });
}
