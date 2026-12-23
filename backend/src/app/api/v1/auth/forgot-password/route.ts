import { NextRequest, NextResponse } from 'next/server';
import {
  generatePasswordResetToken,
  hashPasswordResetToken,
  NO_STORE_HEADERS,
} from '@/lib/auth';
import { handleRoute, parseJsonBody } from '@/lib/http';
import { prisma } from '@/lib/prisma';
import { checkRateLimitDistributed, getClientIp } from '@/lib/rate-limit';
import { forgotPasswordSchema } from '@/lib/validators';

const FORGOT_WINDOW_MS = 15 * 60 * 1000;
const MAX_FORGOT_ATTEMPTS = 5;
const RESET_TOKEN_TTL_MS = 30 * 60 * 1000; // 30 minutes

const GENERIC_MESSAGE =
  'If an active account matches that institution code and email, a password reset token has been generated.';

export async function POST(req: NextRequest) {
  return handleRoute(async () => {
    const dto = await parseJsonBody(req, forgotPasswordSchema);
    const institutionCode = dto.institutionCode.toLowerCase();
    const email = dto.email.toLowerCase();

    await checkRateLimitDistributed(
      `forgot:${getClientIp(req)}:${institutionCode}:${email}`,
      MAX_FORGOT_ATTEMPTS,
      FORGOT_WINDOW_MS,
    );

    const school = await prisma.school.findUnique({
      where: { institutionCode },
      select: { id: true },
    });

    const user = school
      ? await prisma.user.findUnique({
          where: { schoolId_email: { schoolId: school.id, email } },
          select: { id: true, isActive: true, email: true },
        })
      : null;

    if (!school || !user || !user.isActive) {
      return NextResponse.json({ ok: true, message: GENERIC_MESSAGE }, { headers: NO_STORE_HEADERS });
    }

    const rawToken = generatePasswordResetToken();
    const tokenHash = hashPasswordResetToken(rawToken);
    const expiresAt = new Date(Date.now() + RESET_TOKEN_TTL_MS);

    await prisma.$transaction([
      prisma.passwordResetToken.updateMany({
        where: { userId: user.id, usedAt: null },
        data: { usedAt: new Date() },
      }),
      prisma.passwordResetToken.create({
        data: {
          userId: user.id,
          tokenHash,
          expiresAt,
        },
      }),
    ]);

    const isDev = process.env.NODE_ENV !== 'production';
    if (isDev) {
      console.info(
        `[EduPulse Dev Password Reset] user=${user.email} token=${rawToken} expiresAt=${expiresAt.toISOString()}`,
      );
    }

    return NextResponse.json(
      {
        ok: true,
        message: GENERIC_MESSAGE,
        ...(isDev ? { devResetToken: rawToken, expiresAt: expiresAt.toISOString() } : {}),
      },
      { headers: NO_STORE_HEADERS },
    );
  });
}
