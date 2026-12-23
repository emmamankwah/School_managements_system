import { OtpPurpose, Role, SchoolStatus } from '@prisma/client';
import { NextRequest, NextResponse } from 'next/server';
import {
  generatePasswordResetToken,
  hashPasswordResetToken,
  hashRefreshToken,
  issueTokenPair,
  NO_STORE_HEADERS,
  setAuthCookies,
  verifyOtpCodeHash,
} from '@/lib/auth';
import { ApiError, handleRoute, parseJsonBody } from '@/lib/http';
import { prisma } from '@/lib/prisma';
import { checkRateLimitDistributed, clearRateLimitDistributed, getClientIp } from '@/lib/rate-limit';
import { verifyOtpSchema } from '@/lib/validators';

const VERIFY_WINDOW_MS = 15 * 60 * 1000;
const MAX_VERIFY_ATTEMPTS = 15;
const RESET_TOKEN_TTL_MS = 30 * 60 * 1000;

export async function POST(req: NextRequest) {
  return handleRoute(async () => {
    const dto = await parseJsonBody(req, verifyOtpSchema);
    const institutionCode = dto.institutionCode.toLowerCase();
    const email = dto.email.toLowerCase();
    const purpose = dto.purpose;
    const rateKey = `otp-verify:${getClientIp(req)}:${institutionCode}:${email}:${purpose}`;

    await checkRateLimitDistributed(rateKey, MAX_VERIFY_ATTEMPTS, VERIFY_WINDOW_MS);

    const school = await prisma.school.findUnique({
      where: { institutionCode },
    });

    const user = school
      ? await prisma.user.findUnique({
          where: { schoolId_email: { schoolId: school.id, email } },
        })
      : null;

    if (!school || !user || !user.isActive) {
      throw new ApiError(400, 'Invalid or expired verification code.');
    }

    if (user.role !== Role.SUPER_ADMIN && school.status === SchoolStatus.SUSPENDED) {
      throw new ApiError(
        403,
        school.suspendedReason
          ? `This school workspace is suspended: ${school.suspendedReason}`
          : 'This school workspace has been suspended. Please contact platform support.',
      );
    }

    const now = new Date();
    const otpRecord = await prisma.emailOtp.findFirst({
      where: {
        userId: user.id,
        purpose,
        consumedAt: null,
        expiresAt: { gt: now },
      },
      orderBy: { createdAt: 'desc' },
    });

    if (!otpRecord || otpRecord.attempts >= otpRecord.maxAttempts) {
      throw new ApiError(400, 'Invalid or expired verification code.');
    }

    const matches = verifyOtpCodeHash(user.id, purpose, dto.code, otpRecord.codeHash);
    if (!matches) {
      const nextAttempts = otpRecord.attempts + 1;
      const exhausted = nextAttempts >= otpRecord.maxAttempts;
      await prisma.emailOtp.update({
        where: { id: otpRecord.id },
        data: {
          attempts: nextAttempts,
          ...(exhausted ? { consumedAt: now } : {}),
        },
      });
      if (exhausted) {
        throw new ApiError(
          400,
          'Too many incorrect attempts. Please request a new verification code.',
        );
      }
      throw new ApiError(
        400,
        `Incorrect verification code. ${otpRecord.maxAttempts - nextAttempts} attempt(s) remaining.`,
      );
    }

    await prisma.emailOtp.update({
      where: { id: otpRecord.id },
      data: { consumedAt: now },
    });

    await clearRateLimitDistributed(rateKey);

    if (purpose === OtpPurpose.PASSWORD_RESET) {
      const rawResetToken = generatePasswordResetToken();
      const tokenHash = hashPasswordResetToken(rawResetToken);
      const resetExpiresAt = new Date(now.getTime() + RESET_TOKEN_TTL_MS);

      await prisma.$transaction([
        prisma.passwordResetToken.updateMany({
          where: { userId: user.id, usedAt: null },
          data: { usedAt: now },
        }),
        prisma.passwordResetToken.create({
          data: {
            userId: user.id,
            tokenHash,
            expiresAt: resetExpiresAt,
          },
        }),
      ]);

      return NextResponse.json(
        {
          ok: true,
          purpose,
          resetToken: rawResetToken,
          expiresAt: resetExpiresAt.toISOString(),
          message: 'Verification code confirmed. You can now set a new password.',
        },
        { headers: NO_STORE_HEADERS },
      );
    }

    const tokens = await issueTokenPair({
      sub: user.id,
      schoolId: school.id,
      institutionCode: school.institutionCode,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
    });

    await prisma.user.update({
      where: { id: user.id },
      data: {
        refreshTokenHash: hashRefreshToken(tokens.refreshToken),
        lastLoginAt: now,
        ...(purpose === OtpPurpose.EMAIL_VERIFICATION || !user.emailVerifiedAt
          ? { emailVerifiedAt: now }
          : {}),
      },
    });

    const res = NextResponse.json(
      {
        ok: true,
        purpose,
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
