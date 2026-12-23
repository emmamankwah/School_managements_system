import { Role, SchoolStatus } from '@prisma/client';
import { NextRequest, NextResponse } from 'next/server';
import { NO_STORE_HEADERS, requireAuth } from '@/lib/auth';
import { ApiError, handleRoute, parseJsonBody } from '@/lib/http';
import { prisma } from '@/lib/prisma';
import { adminUpdateSchoolSchema } from '@/lib/validators';

const PLATFORM_HQ_CODE = 'platform.edupulse.gh';

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(req: NextRequest, context: RouteContext) {
  return handleRoute(async () => {
    await requireAuth(req, [Role.SUPER_ADMIN]);
    const { id } = await context.params;

    const school = await prisma.school.findUnique({
      where: { id },
      include: {
        settings: true,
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
    if (!school) {
      throw new ApiError(404, 'School not found.');
    }

    return NextResponse.json(school, { headers: NO_STORE_HEADERS });
  });
}

export async function PATCH(req: NextRequest, context: RouteContext) {
  return handleRoute(async () => {
    await requireAuth(req, [Role.SUPER_ADMIN]);
    const { id } = await context.params;
    const dto = await parseJsonBody(req, adminUpdateSchoolSchema);

    const existing = await prisma.school.findUnique({
      where: { id },
      select: { id: true, institutionCode: true, status: true },
    });
    if (!existing) {
      throw new ApiError(404, 'School not found.');
    }
    if (existing.institutionCode === PLATFORM_HQ_CODE && dto.status === SchoolStatus.SUSPENDED) {
      throw new ApiError(400, 'Platform HQ tenant cannot be suspended.');
    }

    const nextStatus = dto.status ?? existing.status;
    const updated = await prisma.$transaction(async (tx) => {
      const school = await tx.school.update({
        where: { id },
        data: {
          ...(dto.schoolName !== undefined ? { schoolName: dto.schoolName } : {}),
          ...(dto.location !== undefined ? { location: dto.location } : {}),
          ...(dto.contactEmail !== undefined ? { contactEmail: dto.contactEmail.toLowerCase() } : {}),
          ...(dto.contactPhone !== undefined ? { contactPhone: dto.contactPhone } : {}),
          ...(dto.headmasterName !== undefined ? { headmasterName: dto.headmasterName } : {}),
          ...(dto.bursarName !== undefined ? { bursarName: dto.bursarName } : {}),
          ...(dto.brandColor !== undefined ? { brandColor: dto.brandColor } : {}),
          ...(dto.status !== undefined ? { status: dto.status } : {}),
          ...(nextStatus === SchoolStatus.ACTIVE
            ? { suspendedReason: null }
            : dto.suspendedReason !== undefined
              ? { suspendedReason: dto.suspendedReason }
              : {}),
        },
        select: {
          id: true,
          institutionCode: true,
          schoolName: true,
          location: true,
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
      });

      // Revoke all active non-Super-Admin sessions immediately when suspending a school
      if (dto.status === SchoolStatus.SUSPENDED) {
        await tx.user.updateMany({
          where: { schoolId: id, role: { not: Role.SUPER_ADMIN } },
          data: { refreshTokenHash: null },
        });
      }

      return school;
    });

    return NextResponse.json(updated, { headers: NO_STORE_HEADERS });
  });
}

export async function DELETE(req: NextRequest, context: RouteContext) {
  return handleRoute(async () => {
    await requireAuth(req, [Role.SUPER_ADMIN]);
    const { id } = await context.params;

    const existing = await prisma.school.findUnique({
      where: { id },
      select: { id: true, institutionCode: true },
    });
    if (!existing) {
      throw new ApiError(404, 'School not found.');
    }
    if (existing.institutionCode === PLATFORM_HQ_CODE) {
      throw new ApiError(400, 'Platform HQ tenant cannot be deleted.');
    }

    await prisma.school.delete({ where: { id } });
    return NextResponse.json({ deleted: true, id }, { headers: NO_STORE_HEADERS });
  });
}
