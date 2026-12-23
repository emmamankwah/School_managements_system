import { RecordStatus, Role } from '@prisma/client';
import { NextRequest, NextResponse } from 'next/server';
import { NO_STORE_HEADERS, requireAuth } from '@/lib/auth';
import { handleRoute, parseJsonBody } from '@/lib/http';
import { prisma } from '@/lib/prisma';
import { createClassroomSchema } from '@/lib/validators';

export async function GET(req: NextRequest) {
  return handleRoute(async () => {
    const user = await requireAuth(req);

    const [classrooms, studentCounts] = await Promise.all([
      prisma.classroom.findMany({
        where: { schoolId: user.schoolId },
        orderBy: [{ level: 'asc' }, { name: 'asc' }],
      }),
      prisma.student.groupBy({
        by: ['className'],
        where: { schoolId: user.schoolId, status: RecordStatus.ACTIVE },
        _count: { _all: true },
      }),
    ]);

    const countByClass = new Map<string, number>();
    for (const row of studentCounts) {
      countByClass.set(row.className, row._count._all);
    }

    const data = classrooms.map((cls) => ({
      ...cls,
      studentCount: countByClass.get(cls.name) ?? 0,
    }));

    return NextResponse.json({ data }, { headers: NO_STORE_HEADERS });
  });
}

export async function POST(req: NextRequest) {
  return handleRoute(async () => {
    const user = await requireAuth(req, [Role.HEADMASTER]);
    const dto = await parseJsonBody(req, createClassroomSchema);

    const settings = await prisma.schoolSettings.findUnique({
      where: { schoolId: user.schoolId },
      select: { academicYear: true },
    });

    const created = await prisma.classroom.create({
      data: {
        schoolId: user.schoolId,
        name: dto.name,
        level: dto.level,
        room: dto.room,
        capacity: dto.capacity,
        classTeacherName: dto.classTeacherName,
        academicYear: dto.academicYear || settings?.academicYear || '2026/27',
      },
    });

    return NextResponse.json({ ...created, studentCount: 0 }, { status: 201, headers: NO_STORE_HEADERS });
  });
}
