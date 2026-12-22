import * as bcrypt from 'bcryptjs';
import { NextRequest, NextResponse } from 'next/server';
import { issueTokenPair, verifyRefreshToken } from '@/lib/auth';
import { ApiError, handleRoute, parseJsonBody } from '@/lib/http';
import { prisma } from '@/lib/prisma';
import { refreshSchema } from '@/lib/validators';

export async function POST(req: NextRequest) {
  return handleRoute(async () => {
    const { refreshToken } = await parseJsonBody(req, refreshSchema);
    const claims = await verifyRefreshToken(refreshToken);

    const user = await prisma.user.findUnique({
      where: { id: claims.sub },
      include: { school: true },
    });

    if (!user || !user.isActive || !user.refreshTokenHash) {
      throw new ApiError(401, 'Session has been revoked.');
    }

    const matches = await bcrypt.compare(refreshToken, user.refreshTokenHash);
    if (!matches) {
      throw new ApiError(401, 'Refresh token does not match active session.');
    }

    const tokens = await issueTokenPair({
      sub: user.id,
      schoolId: user.schoolId,
      institutionCode: user.school.institutionCode,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
    });

    const nextHash = await bcrypt.hash(tokens.refreshToken, 10);
    await prisma.user.update({
      where: { id: user.id },
      data: { refreshTokenHash: nextHash },
    });

    return NextResponse.json(tokens);
  });
}
