import { OtpPurpose } from '@prisma/client';
import { generateOtpCode, hashOtpCode } from './auth';
import { ApiError } from './http';
import { sendOtpEmail } from './mailer';
import { prisma } from './prisma';

export const OTP_TTL_MINUTES = 10;
export const OTP_TTL_MS = OTP_TTL_MINUTES * 60 * 1000;
export const OTP_RESEND_COOLDOWN_MS = 30 * 1000;
export const OTP_RESEND_COOLDOWN_SEC = Math.ceil(OTP_RESEND_COOLDOWN_MS / 1000);

export interface IssueOtpChallengeInput {
  userId: string;
  email: string;
  fullName: string;
  schoolName: string;
  purpose: OtpPurpose;
  enforceCooldown?: boolean;
}

export interface IssuedOtpChallenge {
  purpose: OtpPurpose;
  delivery: 'smtp' | 'dev-fallback';
  expiresAt: string;
  resendAfterSec: number;
  devOtpCode?: string;
}

export async function issueEmailOtpChallenge(
  input: IssueOtpChallengeInput,
): Promise<IssuedOtpChallenge> {
  const { userId, email, fullName, schoolName, purpose, enforceCooldown = true } = input;

  if (enforceCooldown) {
    const latestOtp = await prisma.emailOtp.findFirst({
      where: { userId, purpose, consumedAt: null },
      orderBy: { createdAt: 'desc' },
      select: { createdAt: true },
    });

    if (latestOtp) {
      const elapsed = Date.now() - latestOtp.createdAt.getTime();
      if (elapsed < OTP_RESEND_COOLDOWN_MS) {
        const retryAfterSec = Math.max(1, Math.ceil((OTP_RESEND_COOLDOWN_MS - elapsed) / 1000));
        throw new ApiError(
          429,
          `Please wait ${retryAfterSec} second(s) before requesting another verification code.`,
          { retryAfterSec },
        );
      }
    }
  }

  const code = generateOtpCode();
  const codeHash = hashOtpCode(userId, purpose, code);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + OTP_TTL_MS);

  const createdOtp = await prisma.$transaction(async (tx) => {
    await tx.emailOtp.updateMany({
      where: { userId, purpose, consumedAt: null },
      data: { consumedAt: now },
    });
    return tx.emailOtp.create({
      data: {
        userId,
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
      to: email,
      recipientName: fullName,
      schoolName,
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

  return {
    purpose,
    delivery: deliveryResult.delivery,
    expiresAt: expiresAt.toISOString(),
    resendAfterSec: OTP_RESEND_COOLDOWN_SEC,
    ...(isDev && deliveryResult.delivery === 'dev-fallback' ? { devOtpCode: code } : {}),
  };
}
