import * as bcrypt from 'bcryptjs';
import { Role } from '@prisma/client';
import { NextRequest, NextResponse } from 'next/server';
import { hashRefreshToken, issueTokenPair, NO_STORE_HEADERS, setAuthCookies } from '@/lib/auth';
import { ApiError, handleRoute, parseJsonBody } from '@/lib/http';
import { prisma } from '@/lib/prisma';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { registerSchoolSchema } from '@/lib/validators';

const REGISTER_WINDOW_MS = 15 * 60 * 1000;
const MAX_REGISTER_ATTEMPTS = 10;

export async function POST(req: NextRequest) {
  return handleRoute(async () => {
    checkRateLimit(`register:${getClientIp(req)}`, MAX_REGISTER_ATTEMPTS, REGISTER_WINDOW_MS);

    const dto = await parseJsonBody(req, registerSchoolSchema);
    const institutionCode = dto.institutionCode.toLowerCase();
    const email = dto.email.toLowerCase();

    const existingSchool = await prisma.school.findUnique({
      where: { institutionCode },
      select: { id: true },
    });
    if (existingSchool) {
      throw new ApiError(409, 'An institution with this code is already registered.');
    }

    const passwordHash = await bcrypt.hash(dto.password, 10);
    const now = new Date();
    const termStartDate = new Date(Date.UTC(now.getUTCFullYear(), 8, 1));
    const termEndDate = new Date(Date.UTC(now.getUTCFullYear(), 11, 18));
    const academicYear = `${now.getUTCFullYear()}/${String((now.getUTCFullYear() + 1) % 100).padStart(2, '0')}`;

    const { school, user } = await prisma.$transaction(async (tx) => {
      const createdSchool = await tx.school.create({
        data: {
          institutionCode,
          schoolName: dto.schoolName,
          location: dto.location,
          motto: dto.motto ?? '',
          contactEmail: email,
          contactPhone: dto.contactPhone,
          headmasterName: dto.headmasterName,
          bursarName: dto.bursarName?.trim() || 'Accounts Office',
          brandColor: dto.brandColor || '#3177df',
          settings: {
            create: {
              academicYear,
              currentTerm: 'Term 1',
              termStartDate,
              termEndDate,
            },
          },
        },
      });

      const createdUser = await tx.user.create({
        data: {
          schoolId: createdSchool.id,
          email,
          passwordHash,
          fullName: dto.headmasterName,
          phone: dto.contactPhone,
          role: Role.HEADMASTER,
          isActive: true,
          lastLoginAt: new Date(),
        },
      });

      return { school: createdSchool, user: createdUser };
    });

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
      data: { refreshTokenHash: hashRefreshToken(tokens.refreshToken) },
    });

    const res = NextResponse.json(
      {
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
      { status: 201, headers: NO_STORE_HEADERS },
    );
    setAuthCookies(res, tokens);
    return res;
  });
}
