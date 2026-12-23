import { AttendanceStatus, Role } from '@prisma/client';
import { NextRequest, NextResponse } from 'next/server';
import { NO_STORE_HEADERS, requireAuth } from '@/lib/auth';
import { ApiError, handleRoute, parseJsonBody } from '@/lib/http';
import { sendSmsAlert } from '@/lib/notifications';
import { prisma } from '@/lib/prisma';
import { bulkAttendanceSchema } from '@/lib/validators';

export async function POST(req: NextRequest) {
  return handleRoute(async () => {
    const user = await requireAuth(req, [Role.HEADMASTER, Role.TEACHER]);
    const dto = await parseJsonBody(req, bulkAttendanceSchema);

    const settings = await prisma.schoolSettings.findUnique({
      where: { schoolId: user.schoolId },
      select: {
        currentTerm: true,
        smsAttendanceAlerts: true,
        school: { select: { schoolName: true } },
      },
    });
    const term = dto.term || settings?.currentTerm || 'Term 1';
    const dateObj = new Date(dto.date);

    // Resolve students by either DB id or studentCode within this school
    const requestedIds = Array.from(new Set(dto.entries.map((e) => e.studentId)));
    const students = await prisma.student.findMany({
      where: {
        schoolId: user.schoolId,
        OR: [{ id: { in: requestedIds } }, { studentCode: { in: requestedIds } }],
      },
      select: {
        id: true,
        studentCode: true,
        className: true,
        fullName: true,
        guardianName: true,
        guardianPhone: true,
      },
    });

    const studentMap = new Map<
      string,
      { id: string; className: string; fullName: string; guardianName: string; guardianPhone: string }
    >();
    for (const s of students) {
      const info = {
        id: s.id,
        className: s.className,
        fullName: s.fullName,
        guardianName: s.guardianName,
        guardianPhone: s.guardianPhone,
      };
      studentMap.set(s.id, info);
      studentMap.set(s.studentCode, info);
    }

    const resolvedEntries = dto.entries.map((entry) => {
      const found = studentMap.get(entry.studentId);
      if (!found) {
        throw new ApiError(404, `Student "${entry.studentId}" not found in this school.`);
      }
      return {
        studentId: found.id,
        className: dto.className || found.className,
        status: entry.status,
        fullName: found.fullName,
        guardianName: found.guardianName,
        guardianPhone: found.guardianPhone,
      };
    });

    await prisma.$transaction(
      resolvedEntries.map((entry) =>
        prisma.attendance.upsert({
          where: {
            schoolId_studentId_date: {
              schoolId: user.schoolId,
              studentId: entry.studentId,
              date: dateObj,
            },
          },
          update: {
            status: entry.status,
            className: entry.className,
            term,
            recordedByUserId: user.userId,
          },
          create: {
            schoolId: user.schoolId,
            studentId: entry.studentId,
            className: entry.className,
            term,
            date: dateObj,
            status: entry.status,
            recordedByUserId: user.userId,
          },
        }),
      ),
    );

    let alertsSent = 0;
    if (settings?.smsAttendanceAlerts) {
      const flagged = resolvedEntries.filter(
        (e) => e.status === AttendanceStatus.ABSENT || e.status === AttendanceStatus.LATE,
      );
      const isoDate = dateObj.toISOString().slice(0, 10);
      for (const item of flagged) {
        try {
          await sendSmsAlert({
            to: item.guardianPhone,
            message: `${settings.school.schoolName}: Dear ${item.guardianName}, ${item.fullName} (${item.className}) was marked ${item.status.toLowerCase()} on ${isoDate}.`,
          });
          alertsSent += 1;
        } catch {
          // Never fail attendance recording if SMS gateway is unreachable
        }
      }
    }

    return NextResponse.json(
      {
        ok: true,
        className: dto.className,
        date: dateObj.toISOString().slice(0, 10),
        term,
        savedCount: resolvedEntries.length,
        alertsSent,
      },
      { headers: NO_STORE_HEADERS },
    );
  });
}
