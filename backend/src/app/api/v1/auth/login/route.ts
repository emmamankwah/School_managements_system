import * as bcrypt from 'bcryptjs';
import { NextRequest, NextResponse } from 'next/server';
import { hashRefreshToken, issueTokenPair, NO_STORE_HEADERS, setAuthCookies } from '@/lib/auth';
import { ApiError, handleRoute, parseJsonBody } from '@/lib/http';
import { prisma } from '@/lib/prisma';
import { checkRateLimit, clearRateLimit, getClientIp } from '@/lib/rate-limit';
import { loginSchema } from '@/lib/validators';

// Precomputed dummy bcrypt hash to equalize response timing on unknown users/schools
const DUMMY_PASSWORD_HASH = '$2b$10$CwTycUXWue0Thq9StjUM0uJ8u8H3Y.j9E8s3B7x6q0p1m2n3o4p5q';
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const MAX_LOGIN_ATTEMPTS = 15;

export async function POST(req: NextRequest) {
  return handleRoute(async () => {
    const dto = await parseJsonBody(req, loginSchema);
    const institutionCode = dto.institutionCode.toLowerCase();
    const email = dto.email.toLowerCase();
    const rateKey = `login:${getClientIp(req)}:${institutionCode}:${email}`;

    checkRateLimit(rateKey, MAX_LOGIN_ATTEMPTS, LOGIN_WINDOW_MS);

    const school = await prisma.school.findUnique({
      where: { institutionCode },
    });
    const user = school
      ? await prisma.user.findUnique({
          where: { schoolId_email: { schoolId: school.id, email } },
        })
      : null;

    const passwordMatches = await bcrypt.compare(
      dto.password,
      user?.passwordHash ?? DUMMY_PASSWORD_HASH,
    );

    if (!school || !user || !user.isActive || !passwordMatches) {
      throw new ApiError(401, 'Invalid institution code or credentials.');
    }

    clearRateLimit(rateKey);

    const tokens = await issueTokenPair({
      sub: user.id,
      schoolId: school.id,
      institutionCode: school.institutionCode,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
    });

    const refreshTokenHash = hashRefreshToken(tokens.refreshToken);
    await prisma.user.update({
      where: { id: user.id },
      data: { refreshTokenHash, lastLoginAt: new Date() },
    });

    const res = NextResponse.json(
      {
        ...tokens,
        user: {
          id: user.id,
          email: user.email,
          fullName: user.fullName,
          role: user.role,
          schoolId: school.id,
          institutionCode: school.institutionCode,
          schoolName: school.schoolName,
          brandColor: school.brandColor,
        },
      },
      { headers: NO_STORE_HEADERS },
    );
    setAuthCookies(res, tokens);
    return res;
  });
}
