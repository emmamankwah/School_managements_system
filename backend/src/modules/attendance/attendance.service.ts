import { Injectable, NotFoundException } from '@nestjs/common';
import { AttendanceStatus, Prisma } from '@prisma/client';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto';
import type { AuthenticatedUser } from '../../common/types/auth-user.type';
import { PrismaService } from '../../prisma/prisma.service';
import { StudentsService } from '../students/students.service';
import { CreateAttendanceDto, UpdateAttendanceDto } from './dto/attendance.dto';

@Injectable()
export class AttendanceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly studentsService: StudentsService,
  ) {}

  async findAll(user: AuthenticatedUser, query: PaginationQueryDto) {
    const scopedIds = await this.studentsService.getScopedStudentIds(user);
    const where: Prisma.AttendanceWhereInput = { schoolId: user.schoolId };

    if (scopedIds !== null) where.studentId = { in: scopedIds };
    if (query.className) where.className = query.className;
    if (query.term) where.term = query.term;
    if (query.status && Object.values(AttendanceStatus).includes(query.status as AttendanceStatus)) {
      where.status = query.status as AttendanceStatus;
    }
    if (query.search?.trim()) {
      const q = query.search.trim();
      where.OR = [
        { student: { fullName: { contains: q, mode: 'insensitive' } } },
        { student: { studentCode: { contains: q, mode: 'insensitive' } } },
        { className: { contains: q, mode: 'insensitive' } },
      ];
    }

    const skip = (query.page - 1) * query.pageSize;
    const [data, total] = await this.prisma.$transaction([
      this.prisma.attendance.findMany({
        where,
        include: { student: { select: { id: true, studentCode: true, fullName: true } } },
        orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
        skip,
        take: query.pageSize,
      }),
      this.prisma.attendance.count({ where }),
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

  async create(user: AuthenticatedUser, dto: CreateAttendanceDto) {
    const student = await this.prisma.student.findFirst({
      where: { id: dto.studentId, schoolId: user.schoolId },
    });
    if (!student) throw new NotFoundException('Student not found in this school.');

    const settings = await this.prisma.schoolSettings.findUnique({
      where: { schoolId: user.schoolId },
    });
    const term = dto.term?.trim() || settings?.currentTerm || 'Term 1';
    const date = new Date(dto.date);

    return this.prisma.attendance.upsert({
      where: {
        schoolId_studentId_date: {
          schoolId: user.schoolId,
          studentId: student.id,
          date,
        },
      },
      update: {
        status: dto.status,
        term,
        className: student.className,
        recordedByUserId: user.userId,
      },
      create: {
        schoolId: user.schoolId,
        studentId: student.id,
        className: student.className,
        term,
        date,
        status: dto.status,
        recordedByUserId: user.userId,
      },
      include: { student: { select: { id: true, studentCode: true, fullName: true } } },
    });
  }

  async update(user: AuthenticatedUser, id: string, dto: UpdateAttendanceDto) {
    const existing = await this.prisma.attendance.findFirst({
      where: { id, schoolId: user.schoolId },
    });
    if (!existing) throw new NotFoundException('Attendance record not found.');

    return this.prisma.attendance.update({
      where: { id },
      data: {
        ...(dto.status !== undefined && { status: dto.status }),
        ...(dto.term !== undefined && { term: dto.term.trim() }),
        ...(dto.date !== undefined && { date: new Date(dto.date) }),
        recordedByUserId: user.userId,
      },
      include: { student: { select: { id: true, studentCode: true, fullName: true } } },
    });
  }

  async remove(user: AuthenticatedUser, id: string) {
    const existing = await this.prisma.attendance.findFirst({
      where: { id, schoolId: user.schoolId },
    });
    if (!existing) throw new NotFoundException('Attendance record not found.');
    await this.prisma.attendance.delete({ where: { id } });
    return { deleted: true, id };
  }
}
