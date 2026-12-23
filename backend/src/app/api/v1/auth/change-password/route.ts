import * as bcrypt from 'bcryptjs';
import { NextRequest, NextResponse } from 'next/server';
import { hashRefreshToken, issueTokenPair, NO_STORE_HEADERS, requireAuth, setAuthCookies } from '@/lib/auth';
import { ApiError, handleRoute, parseJsonBody } from '@/lib/http';
import { prisma } from '@/lib/prisma';
import { changePasswordSchema } from '@/lib/validators';

export async function POST(req: NextRequest) {
  return handleRoute(async () => {
    const current = await requireAuth(req);
    const dto = await parseJsonBody(req, changePasswordSchema);

    if (dto.currentPassword === dto.newPassword) {
      throw new ApiError(400, 'New password must be different from the current password.');
    }

    const user = await prisma.user.findUnique({
      where: { id: current.userId },
      include: { school: true },
    });
    if (!user || !user.isActive) {
      throw new ApiError(401, 'Account not found.');
    }

    const matches = await bcrypt.compare(dto.currentPassword, user.passwordHash);
    if (!matches) {
      throw new ApiError(400, 'Current password is incorrect.');
    }

    const passwordHash = await bcrypt.hash(dto.newPassword, 10);
    const tokens = await issueTokenPair({
      sub: user.id,
      schoolId: user.schoolId,
      institutionCode: user.school.institutionCode,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
    });

    await prisma.user.update({
      where: { id: user.id },
      data: {
        passwordHash,
        refreshTokenHash: hashRefreshToken(tokens.refreshToken),
      },
    });

    const res = NextResponse.json({ ok: true, ...tokens }, { headers: NO_STORE_HEADERS });
    setAuthCookies(res, tokens);
    return res;
  });
}
