import { NextRequest, NextResponse } from 'next/server';
import {
  clearAuthCookies,
  NO_STORE_HEADERS,
  REFRESH_COOKIE_NAME,
  requireAuth,
  verifyRefreshToken,
} from '@/lib/auth';
import { handleRoute } from '@/lib/http';
import { prisma } from '@/lib/prisma';

export async function POST(req: NextRequest) {
  return handleRoute(async () => {
    let userId: string | null = null;
    try {
      const user = await requireAuth(req);
      userId = user.userId;
    } catch {
      // Allow logout via valid refresh cookie even if access token already expired
      const refreshCookie = req.cookies.get(REFRESH_COOKIE_NAME)?.value?.trim();
      if (refreshCookie) {
        try {
          const claims = await verifyRefreshToken(refreshCookie);
          userId = claims.sub;
        } catch {
          userId = null;
        }
      }
    }

    if (userId) {
      await prisma.user.updateMany({
        where: { id: userId },
        data: { refreshTokenHash: null },
      });
    }

    const res = NextResponse.json({ ok: true }, { headers: NO_STORE_HEADERS });
    clearAuthCookies(res);
    return res;
  });
}
