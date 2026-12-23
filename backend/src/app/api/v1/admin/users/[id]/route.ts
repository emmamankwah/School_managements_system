import * as bcrypt from 'bcryptjs';
import { Role } from '@prisma/client';
import { NextRequest, NextResponse } from 'next/server';
import { NO_STORE_HEADERS, requireAuth } from '@/lib/auth';
import { ApiError, handleRoute, parseJsonBody } from '@/lib/http';
import { prisma } from '@/lib/prisma';
import { adminUpdateUserSchema } from '@/lib/validators';

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function PATCH(req: NextRequest, context: RouteContext) {
  return handleRoute(async () => {
    const actor = await requireAuth(req, [Role.SUPER_ADMIN]);
    const { id } = await context.params;
    const dto = await parseJsonBody(req, adminUpdateUserSchema);

    const existing = await prisma.user.findUnique({
      where: { id },
      select: { id: true, role: true },
    });
    if (!existing) {
      throw new ApiError(404, 'User not found.');
    }

    if (existing.id === actor.userId) {
      if (dto.isActive === false) {
        throw new ApiError(400, 'You cannot deactivate your own Super-Admin account.');
      }
      if (dto.role && dto.role !== Role.SUPER_ADMIN) {
        throw new ApiError(400, 'You cannot remove your own SUPER_ADMIN role.');
      }
    }

    const passwordHash = dto.password ? await bcrypt.hash(dto.password, 10) : undefined;
    const revokeSessions = dto.isActive === false || Boolean(passwordHash);

    const updated = await prisma.user.update({
      where: { id },
      data: {
        ...(dto.fullName !== undefined ? { fullName: dto.fullName } : {}),
        ...(dto.phone !== undefined ? { phone: dto.phone } : {}),
        ...(dto.role !== undefined ? { role: dto.role } : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
        ...(passwordHash ? { passwordHash } : {}),
        ...(revokeSessions ? { refreshTokenHash: null } : {}),
      },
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
    });

    return NextResponse.json(updated, { headers: NO_STORE_HEADERS });
  });
}
