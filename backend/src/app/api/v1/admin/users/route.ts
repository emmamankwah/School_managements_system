import { Prisma, Role } from '@prisma/client';
import { NextRequest, NextResponse } from 'next/server';
import { NO_STORE_HEADERS, requireAuth } from '@/lib/auth';
import { buildPaginatedResponse, handleRoute, parsePagination } from '@/lib/http';
import { prisma } from '@/lib/prisma';

export async function GET(req: NextRequest) {
  return handleRoute(async () => {
    await requireAuth(req, [Role.SUPER_ADMIN]);

    const { page, pageSize, skip, search, status } = parsePagination(req.nextUrl.searchParams);
    const roleParam = req.nextUrl.searchParams.get('role')?.trim().toUpperCase();
    const schoolIdParam = req.nextUrl.searchParams.get('schoolId')?.trim();

    const where: Prisma.UserWhereInput = {};

    if (schoolIdParam) {
      where.schoolId = schoolIdParam;
    }

    if (roleParam && Object.values(Role).includes(roleParam as Role)) {
      where.role = roleParam as Role;
    }

    if (status === 'active') where.isActive = true;
    if (status === 'inactive') where.isActive = false;

    if (search) {
      where.OR = [
        { fullName: { contains: search, mode: 'insensitive' } },
        { email: { contains: search, mode: 'insensitive' } },
        { school: { schoolName: { contains: search, mode: 'insensitive' } } },
        { school: { institutionCode: { contains: search, mode: 'insensitive' } } },
      ];
    }

    const [users, total] = await Promise.all([
      prisma.user.findMany({
        where,
        skip,
        take: pageSize,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          schoolId: true,
          email: true,
          fullName: true,
          phone: true,
          role: true,
          isActive: true,
          emailVerifiedAt: true,
          lastLoginAt: true,
          createdAt: true,
          school: {
            select: {
              id: true,
              schoolName: true,
              institutionCode: true,
              status: true,
            },
          },
        },
      }),
      prisma.user.count({ where }),
    ]);

    return NextResponse.json(buildPaginatedResponse(users, total, page, pageSize), {
      headers: NO_STORE_HEADERS,
    });
  });
}
