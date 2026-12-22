import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, RecordStatus, Role } from '@prisma/client';
import { PaginatedResponse, PaginationQueryDto } from '../../common/dto/pagination-query.dto';
import type { AuthenticatedUser } from '../../common/types/auth-user.type';
import { generateCode } from '../../common/utils/domain.utils';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateStudentDto, UpdateStudentDto } from './dto/student.dto';

@Injectable()
export class StudentsService {
  constructor(private readonly prisma: PrismaService) {}

  async getScopedStudentIds(user: AuthenticatedUser): Promise<string[] | null> {
    if (user.role === Role.STUDENT) {
      const student = await this.prisma.student.findFirst({
        where: { schoolId: user.schoolId, userId: user.userId },
        select: { id: true },
      });
      return student ? [student.id] : [];
    }

    if (user.role === Role.PARENT) {
      const links = await this.prisma.guardianStudent.findMany({
        where: { guardianUserId: user.userId, student: { schoolId: user.schoolId } },
        select: { studentId: true },
      });
      return links.map((l) => l.studentId);
    }

    return null; // School-wide access for staff roles
  }

  async findAll(
    user: AuthenticatedUser,
    query: PaginationQueryDto,
  ): Promise<PaginatedResponse<unknown>> {
    const scopedIds = await this.getScopedStudentIds(user);
    const where: Prisma.StudentWhereInput = { schoolId: user.schoolId };

    if (scopedIds !== null) {
      where.id = { in: scopedIds };
    }
    if (query.className) {
      where.className = query.className;
    }
    if (query.status && Object.values(RecordStatus).includes(query.status as RecordStatus)) {
      where.status = query.status as RecordStatus;
    }
    if (query.search?.trim()) {
      const q = query.search.trim();
      where.OR = [
        { studentCode: { contains: q, mode: 'insensitive' } },
        { fullName: { contains: q, mode: 'insensitive' } },
        { guardianName: { contains: q, mode: 'insensitive' } },
        { className: { contains: q, mode: 'insensitive' } },
      ];
    }

    const skip = (query.page - 1) * query.pageSize;
    const [data, total] = await this.prisma.$transaction([
      this.prisma.student.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: query.pageSize,
      }),
      this.prisma.student.count({ where }),
    ]);

    return {
      data,
      meta: {
        page: query.page,
        pageSize: query.pageSize,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.pageSize)),
      },
    };
  }

  async findOne(user: AuthenticatedUser, id: string) {
    const scopedIds = await this.getScopedStudentIds(user);
    if (scopedIds !== null && !scopedIds.includes(id)) {
      throw new NotFoundException('Student not found.');
    }

    const student = await this.prisma.student.findFirst({
      where: { id, schoolId: user.schoolId },
    });
    if (!student) {
      throw new NotFoundException('Student not found.');
    }
    return student;
  }

  async create(user: AuthenticatedUser, dto: CreateStudentDto) {
    const studentCode = dto.studentCode?.trim() || generateCode('EP');
    try {
      return await this.prisma.student.create({
        data: {
          schoolId: user.schoolId,
          studentCode,
          fullName: dto.fullName.trim(),
          className: dto.className.trim(),
          guardianName: dto.guardianName.trim(),
          guardianPhone: dto.guardianPhone.trim(),
          status: dto.status ?? RecordStatus.ACTIVE,
        },
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException(`Student code "${studentCode}" already exists.`);
      }
      throw error;
    }
  }

  async update(user: AuthenticatedUser, id: string, dto: UpdateStudentDto) {
    await this.findOne(user, id);
    return this.prisma.student.update({
      where: { id },
      data: {
        ...(dto.studentCode !== undefined && { studentCode: dto.studentCode.trim() }),
        ...(dto.fullName !== undefined && { fullName: dto.fullName.trim() }),
        ...(dto.className !== undefined && { className: dto.className.trim() }),
        ...(dto.guardianName !== undefined && { guardianName: dto.guardianName.trim() }),
        ...(dto.guardianPhone !== undefined && { guardianPhone: dto.guardianPhone.trim() }),
        ...(dto.status !== undefined && { status: dto.status }),
      },
    });
  }

  async remove(user: AuthenticatedUser, id: string) {
    await this.findOne(user, id);
    await this.prisma.student.delete({ where: { id } });
    return { deleted: true, id };
  }
}
