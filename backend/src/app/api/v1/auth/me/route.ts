import { NextRequest, NextResponse } from 'next/server';
import { NO_STORE_HEADERS, requireAuth } from '@/lib/auth';
import { ApiError, handleRoute } from '@/lib/http';
import { prisma } from '@/lib/prisma';

export async function GET(req: NextRequest) {
  return handleRoute(async () => {
    const current = await requireAuth(req);
    const user = await prisma.user.findUnique({
      where: { id: current.userId },
      select: {
        id: true,
        email: true,
        fullName: true,
        phone: true,
        role: true,
        lastLoginAt: true,
        school: {
          select: {
            id: true,
            institutionCode: true,
            schoolName: true,
            location: true,
            brandColor: true,
          },
        },
      },
    });
    if (!user) throw new ApiError(401, 'User account not found.');
    return NextResponse.json(user, { headers: NO_STORE_HEADERS });
  });
}
