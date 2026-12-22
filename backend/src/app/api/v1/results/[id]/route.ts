import { Role } from '@prisma/client';
import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { computeResultMetrics, DEFAULT_GRADE_THRESHOLDS } from '@/lib/domain';
import { ApiError, handleRoute, parseJsonBody } from '@/lib/http';
import { prisma } from '@/lib/prisma';
import { updateResultSchema } from '@/lib/validators';

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(req: NextRequest, { params }: RouteContext) {
  return handleRoute(async () => {
    const user = await requireAuth(req, [Role.HEADMASTER, Role.TEACHER]);
    const { id } = await params;
    const dto = await parseJsonBody(req, updateResultSchema);

    const [existing, settings] = await Promise.all([
      prisma.result.findFirst({ where: { id, schoolId: user.schoolId } }),
      prisma.schoolSettings.findUnique({ where: { schoolId: user.schoolId } }),
    ]);
    if (!existing) throw new ApiError(404, 'Result record not found.');

    const caWeight = settings?.caWeight ?? 40;
    const examWeight = settings?.examWeight ?? 60;
    const thresholds = settings
      ? {
          gradeAThreshold: settings.gradeAThreshold,
          gradeBThreshold: settings.gradeBThreshold,
          gradeCThreshold: settings.gradeCThreshold,
          gradeDThreshold: settings.gradeDThreshold,
        }
      : DEFAULT_GRADE_THRESHOLDS;

    const metrics = computeResultMetrics(
      dto.caScore ?? existing.caScore,
      dto.examScore ?? existing.examScore,
      caWeight,
      examWeight,
      thresholds,
    );

    const updated = await prisma.result.update({
      where: { id },
      data: {
        ...(dto.subject !== undefined && { subject: dto.subject }),
        ...(dto.term !== undefined && { term: dto.term }),
        ...metrics,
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
    const existing = await prisma.result.findFirst({ where: { id, schoolId: user.schoolId } });
    if (!existing) throw new ApiError(404, 'Result record not found.');
    await prisma.result.delete({ where: { id } });
    return NextResponse.json({ deleted: true, id });
  });
}
