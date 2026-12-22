import * as bcrypt from 'bcryptjs';
import { NextRequest, NextResponse } from 'next/server';
import { issueTokenPair } from '@/lib/auth';
import { ApiError, handleRoute, parseJsonBody } from '@/lib/http';
import { prisma } from '@/lib/prisma';
import { loginSchema } from '@/lib/validators';

export async function POST(req: NextRequest) {
  return handleRoute(async () => {
    const dto = await parseJsonBody(req, loginSchema);
    const institutionCode = dto.institutionCode.toLowerCase();
    const email = dto.email.toLowerCase();

    const school = await prisma.school.findUnique({
      where: { institutionCode },
    });
    if (!school) {
      throw new ApiError(401, 'Invalid institution code or credentials.');
    }

    const user = await prisma.user.findUnique({
      where: { schoolId_email: { schoolId: school.id, email } },
    });
    if (!user || !user.isActive) {
      throw new ApiError(401, 'Invalid institution code or credentials.');
    }

    const matches = await bcrypt.compare(dto.password, user.passwordHash);
    if (!matches) {
      throw new ApiError(401, 'Invalid institution code or credentials.');
    }

    const tokens = await issueTokenPair({
      sub: user.id,
      schoolId: school.id,
      institutionCode: school.institutionCode,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
    });

    const refreshTokenHash = await bcrypt.hash(tokens.refreshToken, 10);
    await prisma.user.update({
      where: { id: user.id },
      data: { refreshTokenHash, lastLoginAt: new Date() },
    });

    return NextResponse.json({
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
    });
  });
}
