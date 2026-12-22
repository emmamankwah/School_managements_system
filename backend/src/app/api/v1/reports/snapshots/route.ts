import { Prisma, Role } from '@prisma/client';
import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { ApiError, handleRoute, parseJsonBody } from '@/lib/http';
import { prisma } from '@/lib/prisma';
import { createReportSnapshotSchema } from '@/lib/validators';

const BURSAR_ALLOWED_TABS = new Set(['finance', 'payments']);
const MAX_SNAPSHOTS = 40;

export async function GET(req: NextRequest) {
  return handleRoute(async () => {
    const user = await requireAuth(req, [Role.HEADMASTER, Role.BURSAR]);
    const where: Prisma.ReportSnapshotWhereInput = { schoolId: user.schoolId };
    if (user.role === Role.BURSAR) {
      where.tab = { in: Array.from(BURSAR_ALLOWED_TABS) };
    }
    const snapshots = await prisma.reportSnapshot.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: MAX_SNAPSHOTS,
    });
    return NextResponse.json({ data: snapshots });
  });
}

export async function POST(req: NextRequest) {
  return handleRoute(async () => {
    const user = await requireAuth(req, [Role.HEADMASTER, Role.BURSAR]);
    const dto = await parseJsonBody(req, createReportSnapshotSchema);

    if (user.role === Role.BURSAR && !BURSAR_ALLOWED_TABS.has(dto.tab)) {
      throw new ApiError(403, 'Bursar may only create Finance or Payments report snapshots.');
    }

    const created = await prisma.$transaction(async (tx) => {
      const snap = await tx.reportSnapshot.create({
        data: {
          schoolId: user.schoolId,
          title: dto.title,
          tab: dto.tab,
          tabLabel: dto.tabLabel,
          createdByUserId: user.userId,
          createdByRole: user.role,
          summaryNote: dto.summaryNote?.trim() || null,
          filterSummary: dto.filterSummary,
          rowCount: dto.rowCount,
          filtersJson: dto.filters as Prisma.InputJsonValue,
          kpisJson: dto.kpis as Prisma.InputJsonValue,
        },
      });

      const overflow = await tx.reportSnapshot.findMany({
        where: { schoolId: user.schoolId },
        orderBy: { createdAt: 'desc' },
        skip: MAX_SNAPSHOTS,
        select: { id: true },
      });
      if (overflow.length > 0) {
        await tx.reportSnapshot.deleteMany({
          where: { id: { in: overflow.map((o) => o.id) } },
        });
      }

      return snap;
    });

    return NextResponse.json(created, { status: 201 });
  });
}
