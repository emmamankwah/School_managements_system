import { Role } from '@prisma/client';
import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { ApiError, handleRoute } from '@/lib/http';
import { prisma } from '@/lib/prisma';

const BURSAR_ALLOWED_TABS = new Set(['finance', 'payments']);
type RouteContext = { params: Promise<{ id: string }> };

export async function DELETE(req: NextRequest, { params }: RouteContext) {
  return handleRoute(async () => {
    const user = await requireAuth(req, [Role.HEADMASTER, Role.BURSAR]);
    const { id } = await params;

    const existing = await prisma.reportSnapshot.findFirst({
      where: { id, schoolId: user.schoolId },
    });
    if (!existing) throw new ApiError(404, 'Report snapshot not found.');
    if (user.role === Role.BURSAR && !BURSAR_ALLOWED_TABS.has(existing.tab)) {
      throw new ApiError(403, 'Bursar may only delete Finance or Payments snapshots.');
    }

    await prisma.reportSnapshot.delete({ where: { id } });
    return NextResponse.json({ deleted: true, id });
  });
}
