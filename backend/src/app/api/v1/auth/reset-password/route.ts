import * as bcrypt from 'bcryptjs';
import { NextRequest, NextResponse } from 'next/server';
import { hashPasswordResetToken, NO_STORE_HEADERS } from '@/lib/auth';
import { ApiError, handleRoute, parseJsonBody } from '@/lib/http';
import { prisma } from '@/lib/prisma';
import { checkRateLimitDistributed, getClientIp } from '@/lib/rate-limit';
import { resetPasswordSchema } from '@/lib/validators';

const RESET_WINDOW_MS = 15 * 60 * 1000;
const MAX_RESET_ATTEMPTS = 10;

export async function POST(req: NextRequest) {
  return handleRoute(async () => {
    await checkRateLimitDistributed(`reset:${getClientIp(req)}`, MAX_RESET_ATTEMPTS, RESET_WINDOW_MS);

    const dto = await parseJsonBody(req, resetPasswordSchema);
    const tokenHash = hashPasswordResetToken(dto.token);
    const now = new Date();

    const resetRecord = await prisma.passwordResetToken.findUnique({
      where: { tokenHash },
      include: {
        user: { select: { id: true, isActive: true } },
      },
    });

    if (
      !resetRecord ||
      resetRecord.usedAt !== null ||
      resetRecord.expiresAt <= now ||
      !resetRecord.user.isActive
    ) {
      throw new ApiError(400, 'Password reset token is invalid or has expired.');
    }

    const passwordHash = await bcrypt.hash(dto.newPassword, 10);

    await prisma.$transaction([
      prisma.user.update({
        where: { id: resetRecord.userId },
        data: {
          passwordHash,
          refreshTokenHash: null,
        },
      }),
      prisma.passwordResetToken.updateMany({
        where: { userId: resetRecord.userId, usedAt: null },
        data: { usedAt: now },
      }),
    ]);

    return NextResponse.json(
      {
        ok: true,
        message: 'Your password has been reset. You can now sign in with your new password.',
      },
      { headers: NO_STORE_HEADERS },
    );
  });
}
