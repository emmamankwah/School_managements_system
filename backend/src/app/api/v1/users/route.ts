import * as bcrypt from 'bcryptjs';
import { Prisma, Role } from '@prisma/client';
import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { ApiError, buildPaginatedResponse, handleRoute, parseJsonBody, parsePagination } from '@/lib/http';
import { prisma } from '@/lib/prisma';
import { USER_SAFE_SELECT } from '@/lib/user-select';
import { createUserSchema } from '@/lib/validators';

export async function GET(req: NextRequest) {
  return handleRoute(async () => {
    const current = await requireAuth(req, [Role.HEADMASTER]);
    const query = parsePagination(req.nextUrl.searchParams);
    const roleFilter = req.nextUrl.searchParams.get('role')?.trim().toUpperCase();

    const where: Prisma.UserWhereInput = { schoolId: current.schoolId };
    if (roleFilter && Object.values(Role).includes(roleFilter as Role)) {
      where.role = roleFilter as Role;
    }
    if (query.status) {
      const normalized = query.status.toLowerCase();
      if (normalized === 'active') where.isActive = true;
      if (normalized === 'inactive') where.isActive = false;
    }
    if (query.search) {
      where.OR = [
        { fullName: { contains: query.search, mode: 'insensitive' } },
        { email: { contains: query.search, mode: 'insensitive' } },
        { phone: { contains: query.search, mode: 'insensitive' } },
      ];
    }

    const [data, total] = await prisma.$transaction([
      prisma.user.findMany({
        where,
        select: USER_SAFE_SELECT,
        orderBy: [{ role: 'asc' }, { createdAt: 'desc' }],
        skip: query.skip,
        take: query.pageSize,
      }),
      prisma.user.count({ where }),
    ]);

    return NextResponse.json(buildPaginatedResponse(data, total, query.page, query.pageSize));
  });
}

export async function POST(req: NextRequest) {
  return handleRoute(async () => {
    const current = await requireAuth(req, [Role.HEADMASTER]);
    const dto = await parseJsonBody(req, createUserSchema);
    const email = dto.email.toLowerCase();

    const existing = await prisma.user.findUnique({
      where: { schoolId_email: { schoolId: current.schoolId, email } },
      select: { id: true },
    });
    if (existing) {
      throw new ApiError(409, 'A user with this email already exists in your school.');
    }

    if (dto.studentId) {
      const student = await prisma.student.findFirst({
        where: { id: dto.studentId, schoolId: current.schoolId },
        select: { id: true, userId: true },
      });
      if (!student) throw new ApiError(404, 'Linked student record not found in this school.');
      if (student.userId) throw new ApiError(409, 'Selected student is already linked to another user.');
    }

    if (dto.teacherId) {
      const teacher = await prisma.teacher.findFirst({
        where: { id: dto.teacherId, schoolId: current.schoolId },
        select: { id: true, userId: true },
      });
      if (!teacher) throw new ApiError(404, 'Linked teacher record not found in this school.');
      if (teacher.userId) throw new ApiError(409, 'Selected teacher is already linked to another user.');
    }

    const guardianIds = Array.from(new Set(dto.guardianStudentIds ?? []));
    if (guardianIds.length > 0) {
      const matchingStudents = await prisma.student.count({
        where: { id: { in: guardianIds }, schoolId: current.schoolId },
      });
      if (matchingStudents !== guardianIds.length) {
        throw new ApiError(400, 'One or more linked students do not belong to this school.');
      }
    }

    const passwordHash = await bcrypt.hash(dto.password, 10);

    const created = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          schoolId: current.schoolId,
          email,
          passwordHash,
          fullName: dto.fullName,
          phone: dto.phone?.trim() || null,
          role: dto.role,
          isActive: dto.isActive ?? true,
        },
        select: { id: true },
      });

      if (dto.role === Role.STUDENT && dto.studentId) {
        await tx.student.update({
          where: { id: dto.studentId },
          data: { userId: user.id },
        });
      }

      if (dto.role === Role.TEACHER && dto.teacherId) {
        await tx.teacher.update({
          where: { id: dto.teacherId },
          data: { userId: user.id },
        });
      }

      if (dto.role === Role.PARENT && guardianIds.length > 0) {
        await tx.guardianStudent.createMany({
          data: guardianIds.map((studentId) => ({
            guardianUserId: user.id,
            studentId,
          })),
          skipDuplicates: true,
        });
      }

      return tx.user.findUniqueOrThrow({
        where: { id: user.id },
        select: USER_SAFE_SELECT,
      });
    });

    return NextResponse.json(created, { status: 201 });
  });
}
