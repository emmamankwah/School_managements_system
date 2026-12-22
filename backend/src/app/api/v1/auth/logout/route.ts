import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { handleRoute } from '@/lib/http';
import { prisma } from '@/lib/prisma';

export async function POST(req: NextRequest) {
  return handleRoute(async () => {
    const user = await requireAuth(req);
    await prisma.user.update({
      where: { id: user.userId },
      data: { refreshTokenHash: null },
    });
    return NextResponse.json({ ok: true });
  });
}
