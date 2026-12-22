import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, RecordStatus } from '@prisma/client';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto';
import type { AuthenticatedUser } from '../../common/types/auth-user.type';
import { generateCode } from '../../common/utils/domain.utils';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateTeacherDto, UpdateTeacherDto } from './dto/teacher.dto';

@Injectable()
export class TeachersService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(user: AuthenticatedUser, query: PaginationQueryDto) {
    const where: Prisma.TeacherWhereInput = { schoolId: user.schoolId };

    if (query.className) where.className = query.className;
    if (query.status && Object.values(RecordStatus).includes(query.status as RecordStatus)) {
      where.status = query.status as RecordStatus;
    }
    if (query.search?.trim()) {
      const q = query.search.trim();
      where.OR = [
        { teacherCode: { contains: q, mode: 'insensitive' } },
        { fullName: { contains: q, mode: 'insensitive' } },
        { subject: { contains: q, mode: 'insensitive' } },
        { className: { contains: q, mode: 'insensitive' } },
      ];
    }

    const skip = (query.page - 1) * query.pageSize;
    const [data, total] = await this.prisma.$transaction([
      this.prisma.teacher.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: query.pageSize,
      }),
      this.prisma.teacher.count({ where }),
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
    const teacher = await this.prisma.teacher.findFirst({
      where: { id, schoolId: user.schoolId },
    });
    if (!teacher) throw new NotFoundException('Teacher not found.');
    return teacher;
  }

  async create(user: AuthenticatedUser, dto: CreateTeacherDto) {
    const teacherCode = dto.teacherCode?.trim() || generateCode('T');
    try {
      return await this.prisma.teacher.create({
        data: {
          schoolId: user.schoolId,
          teacherCode,
          fullName: dto.fullName.trim(),
          subject: dto.subject.trim(),
          className: dto.className.trim(),
          phone: dto.phone.trim(),
          status: dto.status ?? RecordStatus.ACTIVE,
        },
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException(`Teacher code "${teacherCode}" already exists.`);
      }
      throw error;
    }
  }

  async update(user: AuthenticatedUser, id: string, dto: UpdateTeacherDto) {
    await this.findOne(user, id);
    return this.prisma.teacher.update({
      where: { id },
      data: {
        ...(dto.teacherCode !== undefined && { teacherCode: dto.teacherCode.trim() }),
        ...(dto.fullName !== undefined && { fullName: dto.fullName.trim() }),
        ...(dto.subject !== undefined && { subject: dto.subject.trim() }),
        ...(dto.className !== undefined && { className: dto.className.trim() }),
        ...(dto.phone !== undefined && { phone: dto.phone.trim() }),
        ...(dto.status !== undefined && { status: dto.status }),
      },
    });
  }

  async remove(user: AuthenticatedUser, id: string) {
    await this.findOne(user, id);
    await this.prisma.teacher.delete({ where: { id } });
    return { deleted: true, id };
  }
}
