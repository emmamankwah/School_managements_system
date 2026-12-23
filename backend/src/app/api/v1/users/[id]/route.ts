import * as bcrypt from 'bcryptjs';
import { Prisma, Role } from '@prisma/client';
import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { ApiError, handleRoute, parseJsonBody } from '@/lib/http';
import { prisma } from '@/lib/prisma';
import { USER_SAFE_SELECT } from '@/lib/user-select';
import { updateUserSchema } from '@/lib/validators';

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(req: NextRequest, { params }: RouteContext) {
  return handleRoute(async () => {
    const current = await requireAuth(req, [Role.HEADMASTER]);
    const { id } = await params;

    const user = await prisma.user.findFirst({
      where: { id, schoolId: current.schoolId },
      select: USER_SAFE_SELECT,
    });
    if (!user) throw new ApiError(404, 'User not found.');
    return NextResponse.json(user);
  });
}

export async function PATCH(req: NextRequest, { params }: RouteContext) {
  return handleRoute(async () => {
    const current = await requireAuth(req, [Role.HEADMASTER]);
    const { id } = await params;
    const dto = await parseJsonBody(req, updateUserSchema);

    const existing = await prisma.user.findFirst({
      where: { id, schoolId: current.schoolId },
      select: { id: true, role: true, isActive: true },
    });
    if (!existing) throw new ApiError(404, 'User not found.');

    const isSelf = existing.id === current.userId;
    if (isSelf && dto.isActive === false) {
      throw new ApiError(400, 'You cannot deactivate your own account.');
    }
    if (isSelf && dto.role && dto.role !== Role.HEADMASTER) {
      throw new ApiError(400, 'You cannot demote your own Headmaster account.');
    }

    const removingActiveHeadmaster =
      existing.role === Role.HEADMASTER &&
      existing.isActive &&
      (dto.isActive === false || (dto.role !== undefined && dto.role !== Role.HEADMASTER));

    if (removingActiveHeadmaster) {
      const otherActiveHeadmasters = await prisma.user.count({
        where: {
          schoolId: current.schoolId,
          role: Role.HEADMASTER,
          isActive: true,
          id: { not: existing.id },
        },
      });
      if (otherActiveHeadmasters === 0) {
        throw new ApiError(400, 'At least one active Headmaster account is required.');
      }
    }

    if (dto.studentId) {
      const student = await prisma.student.findFirst({
        where: { id: dto.studentId, schoolId: current.schoolId },
        select: { id: true, userId: true },
      });
      if (!student) throw new ApiError(404, 'Linked student record not found in this school.');
      if (student.userId && student.userId !== existing.id) {
        throw new ApiError(409, 'Selected student is already linked to another user.');
      }
    }

    if (dto.teacherId) {
      const teacher = await prisma.teacher.findFirst({
        where: { id: dto.teacherId, schoolId: current.schoolId },
        select: { id: true, userId: true },
      });
      if (!teacher) throw new ApiError(404, 'Linked teacher record not found in this school.');
      if (teacher.userId && teacher.userId !== existing.id) {
        throw new ApiError(409, 'Selected teacher is already linked to another user.');
      }
    }

    const guardianIds =
      dto.guardianStudentIds !== undefined ? Array.from(new Set(dto.guardianStudentIds)) : undefined;
    if (guardianIds && guardianIds.length > 0) {
      const count = await prisma.student.count({
        where: { id: { in: guardianIds }, schoolId: current.schoolId },
      });
      if (count !== guardianIds.length) {
        throw new ApiError(400, 'One or more linked students do not belong to this school.');
      }
    }

    const updateData: Prisma.UserUpdateInput = {};
    if (dto.fullName !== undefined) updateData.fullName = dto.fullName;
    if (dto.phone !== undefined) updateData.phone = dto.phone?.trim() || null;
    if (dto.role !== undefined) updateData.role = dto.role;
    if (dto.isActive !== undefined) updateData.isActive = dto.isActive;
    if (dto.password !== undefined) {
      updateData.passwordHash = await bcrypt.hash(dto.password, 10);
    }

    // Revoke active sessions immediately when deactivating, changing role, or resetting password
    const shouldRevokeSession =
      dto.isActive === false ||
      dto.password !== undefined ||
      (dto.role !== undefined && dto.role !== existing.role);
    if (shouldRevokeSession) {
      updateData.refreshTokenHash = null;
    }

    const updated = await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: existing.id },
        data: updateData,
      });

      if (dto.studentId !== undefined) {
        await tx.student.updateMany({
          where: { userId: existing.id, schoolId: current.schoolId },
          data: { userId: null },
        });
        if (dto.studentId) {
          await tx.student.update({
            where: { id: dto.studentId },
            data: { userId: existing.id },
          });
        }
      }

      if (dto.teacherId !== undefined) {
        await tx.teacher.updateMany({
          where: { userId: existing.id, schoolId: current.schoolId },
          data: { userId: null },
        });
        if (dto.teacherId) {
          await tx.teacher.update({
            where: { id: dto.teacherId },
            data: { userId: existing.id },
          });
        }
      }

      if (guardianIds !== undefined) {
        await tx.guardianStudent.deleteMany({
          where: { guardianUserId: existing.id },
        });
        if (guardianIds.length > 0) {
          await tx.guardianStudent.createMany({
            data: guardianIds.map((studentId) => ({
              guardianUserId: existing.id,
              studentId,
            })),
            skipDuplicates: true,
          });
        }
      }

      return tx.user.findUniqueOrThrow({
        where: { id: existing.id },
        select: USER_SAFE_SELECT,
      });
    });

    return NextResponse.json(updated);
  });
}

export async function DELETE(req: NextRequest, { params }: RouteContext) {
  return handleRoute(async () => {
    const current = await requireAuth(req, [Role.HEADMASTER]);
    const { id } = await params;

    const existing = await prisma.user.findFirst({
      where: { id, schoolId: current.schoolId },
      select: { id: true, role: true, isActive: true },
    });
    if (!existing) throw new ApiError(404, 'User not found.');

    if (existing.id === current.userId) {
      throw new ApiError(400, 'You cannot delete your own account.');
    }

    if (existing.role === Role.HEADMASTER && existing.isActive) {
      const otherActiveHeadmasters = await prisma.user.count({
        where: {
          schoolId: current.schoolId,
          role: Role.HEADMASTER,
          isActive: true,
          id: { not: existing.id },
        },
      });
      if (otherActiveHeadmasters === 0) {
        throw new ApiError(400, 'At least one active Headmaster account is required.');
      }
    }

    await prisma.user.delete({ where: { id: existing.id } });
    return NextResponse.json({ deleted: true, id: existing.id });
  });
}
