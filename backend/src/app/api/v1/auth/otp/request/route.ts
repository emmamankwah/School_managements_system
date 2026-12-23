import { NextRequest, NextResponse } from 'next/server';
import { generateOtpCode, hashOtpCode, NO_STORE_HEADERS } from '@/lib/auth';
import { ApiError, handleRoute, parseJsonBody } from '@/lib/http';
import { isGoogleSmtpConfigured, sendOtpEmail } from '@/lib/mailer';
import { prisma } from '@/lib/prisma';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { requestOtpSchema } from '@/lib/validators';

const OTP_WINDOW_MS = 15 * 60 * 1000;
const MAX_OTP_REQUESTS = 5;
const OTP_TTL_MINUTES = 10;
const OTP_TTL_MS = OTP_TTL_MINUTES * 60 * 1000;
const RESEND_COOLDOWN_MS = 30 * 1000;

const GENERIC_MESSAGE =
  'If an active account matches that institution code and email, a 6-digit verification code has been sent.';

export async function POST(req: NextRequest) {
  return handleRoute(async () => {
    const dto = await parseJsonBody(req, requestOtpSchema);
    const institutionCode = dto.institutionCode.toLowerCase();
    const email = dto.email.toLowerCase();
    const purpose = dto.purpose;

    checkRateLimit(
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
          resendAfterSec: Math.ceil(RESEND_COOLDOWN_MS / 1000),
        },
        { headers: NO_STORE_HEADERS },
      );
    }

    const latestOtp = await prisma.emailOtp.findFirst({
      where: { userId: user.id, purpose, consumedAt: null },
      orderBy: { createdAt: 'desc' },
      select: { createdAt: true },
    });

    if (latestOtp) {
      const elapsed = Date.now() - latestOtp.createdAt.getTime();
      if (elapsed < RESEND_COOLDOWN_MS) {
        const retryAfterSec = Math.max(1, Math.ceil((RESEND_COOLDOWN_MS - elapsed) / 1000));
        throw new ApiError(
          429,
          `Please wait ${retryAfterSec} second(s) before requesting another verification code.`,
          { retryAfterSec },
        );
      }
    }

    const code = generateOtpCode();
    const codeHash = hashOtpCode(user.id, purpose, code);
    const now = new Date();
    const expiresAt = new Date(now.getTime() + OTP_TTL_MS);

    const createdOtp = await prisma.$transaction(async (tx) => {
      await tx.emailOtp.updateMany({
        where: { userId: user.id, purpose, consumedAt: null },
        data: { consumedAt: now },
      });
      return tx.emailOtp.create({
        data: {
          userId: user.id,
          purpose,
          codeHash,
          expiresAt,
        },
        select: { id: true },
      });
    });

    let deliveryResult;
    try {
      deliveryResult = await sendOtpEmail({
        to: user.email,
        recipientName: user.fullName,
        schoolName: school.schoolName,
        code,
        purpose,
        expiresInMinutes: OTP_TTL_MINUTES,
      });
    } catch (err) {
      await prisma.emailOtp.update({
        where: { id: createdOtp.id },
        data: { consumedAt: new Date() },
      });
      throw err;
    }

    const isDev = process.env.NODE_ENV !== 'production';

    return NextResponse.json(
      {
        ok: true,
        purpose,
        message: GENERIC_MESSAGE,
        delivery: deliveryResult.delivery,
        expiresAt: expiresAt.toISOString(),
        resendAfterSec: Math.ceil(RESEND_COOLDOWN_MS / 1000),
        ...(isDev && deliveryResult.delivery === 'dev-fallback' ? { devOtpCode: code } : {}),
      },
      { headers: NO_STORE_HEADERS },
    );
  });
}
