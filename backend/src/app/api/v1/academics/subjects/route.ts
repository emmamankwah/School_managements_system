import { Role } from '@prisma/client';
import { NextRequest, NextResponse } from 'next/server';
import { NO_STORE_HEADERS, requireAuth } from '@/lib/auth';
import { handleRoute, parseJsonBody } from '@/lib/http';
import { prisma } from '@/lib/prisma';
import { createSubjectSchema } from '@/lib/validators';

export async function GET(req: NextRequest) {
  return handleRoute(async () => {
    const user = await requireAuth(req);
    const data = await prisma.subject.findMany({
      where: { schoolId: user.schoolId },
      orderBy: [{ isCore: 'desc' }, { name: 'asc' }],
    });
    return NextResponse.json({ data }, { headers: NO_STORE_HEADERS });
  });
}

export async function POST(req: NextRequest) {
  return handleRoute(async () => {
    const user = await requireAuth(req, [Role.HEADMASTER]);
    const dto = await parseJsonBody(req, createSubjectSchema);

    const created = await prisma.subject.create({
      data: {
        schoolId: user.schoolId,
        code: dto.code.toUpperCase(),
        name: dto.name,
        department: dto.department,
        isCore: dto.isCore,
      },
    });

    return NextResponse.json(created, { status: 201, headers: NO_STORE_HEADERS });
  });
}
