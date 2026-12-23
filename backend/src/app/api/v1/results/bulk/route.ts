import { Role } from '@prisma/client';
import { NextRequest, NextResponse } from 'next/server';
import { NO_STORE_HEADERS, requireAuth } from '@/lib/auth';
import { computeResultMetrics, DEFAULT_GRADE_THRESHOLDS } from '@/lib/domain';
import { ApiError, handleRoute, parseJsonBody } from '@/lib/http';
import { prisma } from '@/lib/prisma';
import { bulkResultsSchema } from '@/lib/validators';

export async function POST(req: NextRequest) {
  return handleRoute(async () => {
    const user = await requireAuth(req, [Role.HEADMASTER, Role.TEACHER]);
    const dto = await parseJsonBody(req, bulkResultsSchema);

    const settings = await prisma.schoolSettings.findUnique({
      where: { schoolId: user.schoolId },
    });
    const term = dto.term || settings?.currentTerm || 'Term 1';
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

    const requestedIds = Array.from(new Set(dto.entries.map((e) => e.studentId)));
    const students = await prisma.student.findMany({
      where: {
        schoolId: user.schoolId,
        OR: [{ id: { in: requestedIds } }, { studentCode: { in: requestedIds } }],
      },
      select: { id: true, studentCode: true, className: true },
    });

    const studentMap = new Map<string, { id: string; className: string }>();
    for (const s of students) {
      studentMap.set(s.id, { id: s.id, className: s.className });
      studentMap.set(s.studentCode, { id: s.id, className: s.className });
    }

    const prepared = dto.entries.map((entry) => {
      const found = studentMap.get(entry.studentId);
      if (!found) {
        throw new ApiError(404, `Student "${entry.studentId}" not found in this school.`);
      }
      const metrics = computeResultMetrics(
        entry.caScore,
        entry.examScore,
        caWeight,
        examWeight,
        thresholds,
      );
      return {
        studentId: found.id,
        className: dto.className || found.className,
        ...metrics,
      };
    });

    await prisma.$transaction(
      prepared.map((row) =>
        prisma.result.upsert({
          where: {
            schoolId_studentId_term_subject: {
              schoolId: user.schoolId,
              studentId: row.studentId,
              term,
              subject: dto.subject,
            },
          },
          update: {
            className: row.className,
            caScore: row.caScore,
            examScore: row.examScore,
            totalScore: row.totalScore,
            grade: row.grade,
            recordedByUserId: user.userId,
          },
          create: {
            schoolId: user.schoolId,
            studentId: row.studentId,
            className: row.className,
            term,
            subject: dto.subject,
            caScore: row.caScore,
            examScore: row.examScore,
            totalScore: row.totalScore,
            grade: row.grade,
            recordedByUserId: user.userId,
          },
        }),
      ),
    );

    return NextResponse.json(
      {
        ok: true,
        className: dto.className,
        subject: dto.subject,
        term,
        savedCount: prepared.length,
      },
      { headers: NO_STORE_HEADERS },
    );
  });
}
