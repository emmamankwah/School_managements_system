import * as bcrypt from 'bcryptjs';
import { Prisma, Role, SchoolStatus } from '@prisma/client';
import { NextRequest, NextResponse } from 'next/server';
import { NO_STORE_HEADERS, requireAuth } from '@/lib/auth';
import {
  ApiError,
  buildPaginatedResponse,
  handleRoute,
  parseJsonBody,
  parsePagination,
} from '@/lib/http';
import { prisma } from '@/lib/prisma';
import { adminCreateSchoolSchema } from '@/lib/validators';

const PLATFORM_HQ_CODE = 'platform.edupulse.gh';

export async function GET(req: NextRequest) {
  return handleRoute(async () => {
    await requireAuth(req, [Role.SUPER_ADMIN]);

    const { page, pageSize, skip, search, status } = parsePagination(req.nextUrl.searchParams);
    const includePlatform = req.nextUrl.searchParams.get('includePlatform') === 'true';

    const where: Prisma.SchoolWhereInput = {
      ...(!includePlatform ? { institutionCode: { not: PLATFORM_HQ_CODE } } : {}),
    };

    if (status && Object.values(SchoolStatus).includes(status.toUpperCase() as SchoolStatus)) {
      where.status = status.toUpperCase() as SchoolStatus;
    }

    if (search) {
      where.OR = [
        { schoolName: { contains: search, mode: 'insensitive' } },
        { institutionCode: { contains: search, mode: 'insensitive' } },
        { location: { contains: search, mode: 'insensitive' } },
        { contactEmail: { contains: search, mode: 'insensitive' } },
        { headmasterName: { contains: search, mode: 'insensitive' } },
      ];
    }

    const [schools, total] = await Promise.all([
      prisma.school.findMany({
        where,
        skip,
        take: pageSize,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          institutionCode: true,
          schoolName: true,
          location: true,
          motto: true,
          contactEmail: true,
          contactPhone: true,
          headmasterName: true,
          bursarName: true,
          brandColor: true,
          status: true,
          suspendedReason: true,
          createdAt: true,
          updatedAt: true,
          _count: {
            select: {
              users: true,
              students: true,
              teachers: true,
              feeInvoices: true,
              payments: true,
            },
          },
        },
      }),
      prisma.school.count({ where }),
    ]);

    return NextResponse.json(buildPaginatedResponse(schools, total, page, pageSize), {
      headers: NO_STORE_HEADERS,
    });
  });
}

export async function POST(req: NextRequest) {
  return handleRoute(async () => {
    await requireAuth(req, [Role.SUPER_ADMIN]);

    const dto = await parseJsonBody(req, adminCreateSchoolSchema);
    const institutionCode = dto.institutionCode.toLowerCase();
    const email = dto.email.toLowerCase();

    const existing = await prisma.school.findUnique({
      where: { institutionCode },
      select: { id: true },
    });
    if (existing) {
      throw new ApiError(409, 'An institution with this code already exists.');
    }

    const passwordHash = await bcrypt.hash(dto.password, 10);
    const now = new Date();
    const termStartDate = new Date(Date.UTC(now.getUTCFullYear(), 8, 1));
    const termEndDate = new Date(Date.UTC(now.getUTCFullYear(), 11, 18));
    const academicYear = `${now.getUTCFullYear()}/${String((now.getUTCFullYear() + 1) % 100).padStart(2, '0')}`;

    const created = await prisma.$transaction(async (tx) => {
      const school = await tx.school.create({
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
          status: dto.status,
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

      await tx.user.create({
        data: {
          schoolId: school.id,
          email,
          passwordHash,
          fullName: dto.headmasterName,
          phone: dto.contactPhone,
          role: Role.HEADMASTER,
          isActive: true,
          emailVerifiedAt: now,
        },
      });

      return tx.school.findUniqueOrThrow({
        where: { id: school.id },
        select: {
          id: true,
          institutionCode: true,
          schoolName: true,
          location: true,
          contactEmail: true,
          contactPhone: true,
          headmasterName: true,
          brandColor: true,
          status: true,
          suspendedReason: true,
          createdAt: true,
          _count: {
            select: {
              users: true,
              students: true,
              teachers: true,
              feeInvoices: true,
              payments: true,
            },
          },
        },
      });
    });

    return NextResponse.json(created, { status: 201, headers: NO_STORE_HEADERS });
  });
}
