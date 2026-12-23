import { NextRequest, NextResponse } from 'next/server';
import {
  hashRefreshToken,
  issueTokenPair,
  NO_STORE_HEADERS,
  verifyRefreshToken,
  verifyRefreshTokenHash,
} from '@/lib/auth';
import { ApiError, handleRoute, parseJsonBody } from '@/lib/http';
import { prisma } from '@/lib/prisma';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { refreshSchema } from '@/lib/validators';

const REFRESH_WINDOW_MS = 15 * 60 * 1000;
const MAX_REFRESH_ATTEMPTS = 40;

export async function POST(req: NextRequest) {
  return handleRoute(async () => {
    checkRateLimit(`refresh:${getClientIp(req)}`, MAX_REFRESH_ATTEMPTS, REFRESH_WINDOW_MS);

    const { refreshToken } = await parseJsonBody(req, refreshSchema);
    const claims = await verifyRefreshToken(refreshToken);

    const user = await prisma.user.findUnique({
      where: { id: claims.sub },
      include: { school: true },
    });

    if (!user || !user.isActive || user.schoolId !== claims.schoolId || !user.refreshTokenHash) {
      throw new ApiError(401, 'Session has been revoked.');
    }

    const matches = verifyRefreshTokenHash(refreshToken, user.refreshTokenHash);
    if (!matches) {
      // Refresh token reuse / theft detection: invalidate active session immediately
      await prisma.user.update({
        where: { id: user.id },
        data: { refreshTokenHash: null },
      });
      throw new ApiError(401, 'Refresh token reuse detected. Please sign in again.');
    }

    const tokens = await issueTokenPair({
      sub: user.id,
      schoolId: user.schoolId,
      institutionCode: user.school.institutionCode,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
    });

    const nextHash = hashRefreshToken(tokens.refreshToken);
    await prisma.user.update({
      where: { id: user.id },
      data: { refreshTokenHash: nextHash },
    });

    return NextResponse.json(tokens, { headers: NO_STORE_HEADERS });
  });
}
