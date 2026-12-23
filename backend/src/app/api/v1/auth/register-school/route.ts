import * as bcrypt from 'bcryptjs';
import { OtpPurpose, Role } from '@prisma/client';
import { NextRequest, NextResponse } from 'next/server';
import { NO_STORE_HEADERS } from '@/lib/auth';
import { ApiError, handleRoute, parseJsonBody } from '@/lib/http';
import { issueEmailOtpChallenge } from '@/lib/otp';
import { prisma } from '@/lib/prisma';
import { checkRateLimitDistributed, getClientIp } from '@/lib/rate-limit';
import { registerSchoolSchema } from '@/lib/validators';

const REGISTER_WINDOW_MS = 15 * 60 * 1000;
const MAX_REGISTER_ATTEMPTS = 10;

export async function POST(req: NextRequest) {
  return handleRoute(async () => {
    await checkRateLimitDistributed(
      `register:${getClientIp(req)}`,
      MAX_REGISTER_ATTEMPTS,
      REGISTER_WINDOW_MS,
    );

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
          emailVerifiedAt: null,
        },
      });

      return { school: createdSchool, user: createdUser };
    });

    const challenge = await issueEmailOtpChallenge({
      userId: user.id,
      email: user.email,
      fullName: user.fullName,
      schoolName: school.schoolName,
      purpose: OtpPurpose.EMAIL_VERIFICATION,
      enforceCooldown: false,
    });

    return NextResponse.json(
      {
        requiresOtp: true,
        institutionCode: school.institutionCode,
        email: user.email,
        schoolName: school.schoolName,
        message:
          'School workspace created! Enter the 6-digit verification code sent to your email to verify your account and sign in.',
        ...challenge,
      },
      { status: 201, headers: NO_STORE_HEADERS },
    );
  });
}
