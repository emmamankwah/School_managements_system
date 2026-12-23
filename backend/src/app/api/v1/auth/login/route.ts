import * as bcrypt from 'bcryptjs';
import { OtpPurpose, Role, SchoolStatus } from '@prisma/client';
import { NextRequest, NextResponse } from 'next/server';
import { NO_STORE_HEADERS } from '@/lib/auth';
import { ApiError, handleRoute, parseJsonBody } from '@/lib/http';
import { issueEmailOtpChallenge } from '@/lib/otp';
import { prisma } from '@/lib/prisma';
import { checkRateLimitDistributed, clearRateLimitDistributed, getClientIp } from '@/lib/rate-limit';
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

    await checkRateLimitDistributed(rateKey, MAX_LOGIN_ATTEMPTS, LOGIN_WINDOW_MS);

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

    if (user.role !== Role.SUPER_ADMIN && school.status === SchoolStatus.SUSPENDED) {
      throw new ApiError(
        403,
        school.suspendedReason
          ? `This school workspace is suspended: ${school.suspendedReason}`
          : 'This school workspace has been suspended. Please contact platform support.',
      );
    }

    await clearRateLimitDistributed(rateKey);

    const purpose = user.emailVerifiedAt ? OtpPurpose.LOGIN : OtpPurpose.EMAIL_VERIFICATION;
    const challenge = await issueEmailOtpChallenge({
      userId: user.id,
      email: user.email,
      fullName: user.fullName,
      schoolName: school.schoolName,
      purpose,
      enforceCooldown: false,
    });

    const message =
      purpose === OtpPurpose.EMAIL_VERIFICATION
        ? 'Password verified. Please verify your email with the 6-digit code sent to your inbox.'
        : 'Password verified. Enter the 6-digit 2FA verification code sent to your email.';

    return NextResponse.json(
      {
        requiresOtp: true,
        institutionCode: school.institutionCode,
        email: user.email,
        message,
        ...challenge,
      },
      { headers: NO_STORE_HEADERS },
    );
  });
}
