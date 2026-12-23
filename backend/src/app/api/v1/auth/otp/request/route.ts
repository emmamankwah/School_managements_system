import { NextRequest, NextResponse } from 'next/server';
import { NO_STORE_HEADERS } from '@/lib/auth';
import { handleRoute, parseJsonBody } from '@/lib/http';
import { isGoogleSmtpConfigured } from '@/lib/mailer';
import { issueEmailOtpChallenge, OTP_RESEND_COOLDOWN_SEC } from '@/lib/otp';
import { prisma } from '@/lib/prisma';
import { checkRateLimitDistributed, getClientIp } from '@/lib/rate-limit';
import { requestOtpSchema } from '@/lib/validators';

const OTP_WINDOW_MS = 15 * 60 * 1000;
const MAX_OTP_REQUESTS = 5;

const GENERIC_MESSAGE =
  'If an active account matches that institution code and email, a 6-digit verification code has been sent.';

export async function POST(req: NextRequest) {
  return handleRoute(async () => {
    const dto = await parseJsonBody(req, requestOtpSchema);
    const institutionCode = dto.institutionCode.toLowerCase();
    const email = dto.email.toLowerCase();
    const purpose = dto.purpose;

    await checkRateLimitDistributed(
      `otp-req:${getClientIp(req)}:${institutionCode}:${email}:${purpose}`,
      MAX_OTP_REQUESTS,
      OTP_WINDOW_MS,
    );

    const school = await prisma.school.findUnique({
      where: { institutionCode },
      select: { id: true, schoolName: true },
    });

    const user = school
      ? await prisma.user.findUnique({
          where: { schoolId_email: { schoolId: school.id, email } },
          select: { id: true, email: true, fullName: true, isActive: true },
        })
      : null;

    if (!school || !user || !user.isActive) {
      return NextResponse.json(
        {
          ok: true,
          purpose,
          message: GENERIC_MESSAGE,
          delivery: isGoogleSmtpConfigured() ? 'smtp' : 'dev-fallback',
          resendAfterSec: OTP_RESEND_COOLDOWN_SEC,
        },
        { headers: NO_STORE_HEADERS },
      );
    }

    const challenge = await issueEmailOtpChallenge({
      userId: user.id,
      email: user.email,
      fullName: user.fullName,
      schoolName: school.schoolName,
      purpose,
      enforceCooldown: true,
    });

    return NextResponse.json(
      {
        ok: true,
        message: GENERIC_MESSAGE,
        ...challenge,
      },
      { headers: NO_STORE_HEADERS },
    );
  });
}
