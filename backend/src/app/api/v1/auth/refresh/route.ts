import { NextRequest, NextResponse } from 'next/server';
import {
  clearAuthCookies,
  extractRefreshToken,
  hashRefreshToken,
  issueTokenPair,
  NO_STORE_HEADERS,
  setAuthCookies,
  verifyRefreshToken,
  verifyRefreshTokenHash,
} from '@/lib/auth';
import { ApiError, handleRoute } from '@/lib/http';
import { prisma } from '@/lib/prisma';
import { checkRateLimitDistributed, getClientIp } from '@/lib/rate-limit';
import { refreshSchema } from '@/lib/validators';

const REFRESH_WINDOW_MS = 15 * 60 * 1000;
const MAX_REFRESH_ATTEMPTS = 40;

export async function POST(req: NextRequest) {
  return handleRoute(async () => {
    await checkRateLimitDistributed(`refresh:${getClientIp(req)}`, MAX_REFRESH_ATTEMPTS, REFRESH_WINDOW_MS);

    let bodyToken: string | undefined;
    try {
      const raw = await req.json();
      const parsed = refreshSchema.parse(raw);
      bodyToken = parsed.refreshToken;
    } catch {
      // Allow cookie-only refresh requests with empty body
    }

    const refreshToken = extractRefreshToken(req, bodyToken);
    const claims = await verifyRefreshToken(refreshToken);

    const user = await prisma.user.findUnique({
      where: { id: claims.sub },
      include: { school: true },
    });

    if (!user || !user.isActive || user.schoolId !== claims.schoolId || !user.refreshTokenHash) {
      const res = NextResponse.json(
        { error: 'Session has been revoked.' },
        { status: 401, headers: NO_STORE_HEADERS },
      );
      clearAuthCookies(res);
      return res;
    }

    const matches = verifyRefreshTokenHash(refreshToken, user.refreshTokenHash);
    if (!matches) {
      // Refresh token reuse / theft detection: invalidate active session immediately
      await prisma.user.update({
        where: { id: user.id },
        data: { refreshTokenHash: null },
      });
      const res = NextResponse.json(
        { error: 'Refresh token reuse detected. Please sign in again.' },
        { status: 401, headers: NO_STORE_HEADERS },
      );
      clearAuthCookies(res);
      return res;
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

    const res = NextResponse.json(tokens, { headers: NO_STORE_HEADERS });
    setAuthCookies(res, tokens);
    return res;
  });
}
