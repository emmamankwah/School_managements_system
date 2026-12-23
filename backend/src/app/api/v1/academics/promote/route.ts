import { RecordStatus, Role } from '@prisma/client';
import { NextRequest, NextResponse } from 'next/server';
import { NO_STORE_HEADERS, requireAuth } from '@/lib/auth';
import { ApiError, handleRoute, parseJsonBody } from '@/lib/http';
import { prisma } from '@/lib/prisma';
import { promoteStudentsSchema } from '@/lib/validators';

export async function POST(req: NextRequest) {
  return handleRoute(async () => {
    const user = await requireAuth(req, [Role.HEADMASTER]);
    const dto = await parseJsonBody(req, promoteStudentsSchema);

    const students = await prisma.student.findMany({
      where: {
        schoolId: user.schoolId,
        className: dto.fromClass,
        status: RecordStatus.ACTIVE,
        ...(dto.studentIds && dto.studentIds.length > 0 ? { id: { in: dto.studentIds } } : {}),
      },
      select: { id: true, studentCode: true, fullName: true },
    });

    if (students.length === 0) {
      throw new ApiError(400, `No active students found in ${dto.fromClass} to process.`);
    }

    const targetIds = students.map((s) => s.id);
    const isGraduate = dto.action === 'GRADUATE';
    const summary = isGraduate
      ? `Graduated ${students.length} student(s) from ${dto.fromClass}`
      : `Promoted ${students.length} student(s) from ${dto.fromClass} to ${dto.toClass}`;

    await prisma.$transaction(async (tx) => {
      if (isGraduate) {
        await tx.student.updateMany({
          where: { id: { in: targetIds }, schoolId: user.schoolId },
          data: { status: RecordStatus.GRADUATED },
        });
      } else {
        await tx.student.updateMany({
          where: { id: { in: targetIds }, schoolId: user.schoolId },
          data: { className: dto.toClass! },
        });
      }

      await tx.settingsAuditLog.create({
        data: {
          schoolId: user.schoolId,
          actorUserId: user.userId,
          actorName: user.fullName,
          actorRole: user.role,
          section: 'academics',
          summary,
          changesJson: [
            {
              field: isGraduate ? 'graduation' : 'promotion',
              from: dto.fromClass,
              to: isGraduate ? 'GRADUATED' : dto.toClass!,
            },
          ],
        },
      });
    });

    return NextResponse.json(
      {
        ok: true,
        action: dto.action,
        fromClass: dto.fromClass,
        toClass: isGraduate ? null : dto.toClass,
        affectedCount: students.length,
        summary,
      },
      { headers: NO_STORE_HEADERS },
    );
  });
}
