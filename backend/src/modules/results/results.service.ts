import { Injectable, NotFoundException } from '@nestjs/common';
import { GradeLetter, Prisma } from '@prisma/client';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto';
import type { AuthenticatedUser } from '../../common/types/auth-user.type';
import {
  computeResultMetrics,
  DEFAULT_GRADE_THRESHOLDS,
} from '../../common/utils/domain.utils';
import { PrismaService } from '../../prisma/prisma.service';
import { StudentsService } from '../students/students.service';
import { CreateResultDto, UpdateResultDto } from './dto/result.dto';

@Injectable()
export class ResultsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly studentsService: StudentsService,
  ) {}

  async findAll(user: AuthenticatedUser, query: PaginationQueryDto) {
    const scopedIds = await this.studentsService.getScopedStudentIds(user);
    const where: Prisma.ResultWhereInput = { schoolId: user.schoolId };

    if (scopedIds !== null) where.studentId = { in: scopedIds };
    if (query.className) where.className = query.className;
    if (query.term) where.term = query.term;
    if (query.status && Object.values(GradeLetter).includes(query.status as GradeLetter)) {
      where.grade = query.status as GradeLetter;
    }
    if (query.search?.trim()) {
      const q = query.search.trim();
      where.OR = [
        { subject: { contains: q, mode: 'insensitive' } },
        { student: { fullName: { contains: q, mode: 'insensitive' } } },
        { student: { studentCode: { contains: q, mode: 'insensitive' } } },
      ];
    }

    const skip = (query.page - 1) * query.pageSize;
    const [data, total] = await this.prisma.$transaction([
      this.prisma.result.findMany({
        where,
        include: { student: { select: { id: true, studentCode: true, fullName: true } } },
        orderBy: [{ createdAt: 'desc' }],
        skip,
        take: query.pageSize,
      }),
      this.prisma.result.count({ where }),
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

  async create(user: AuthenticatedUser, dto: CreateResultDto) {
    const [student, settings] = await Promise.all([
      this.prisma.student.findFirst({ where: { id: dto.studentId, schoolId: user.schoolId } }),
      this.prisma.schoolSettings.findUnique({ where: { schoolId: user.schoolId } }),
    ]);

    if (!student) throw new NotFoundException('Student not found in this school.');

    const caWeight = settings?.caWeight ?? 40;
    const examWeight = settings?.examWeight ?? 60;
    const thresholds = settings
      ? {
          gradeAThreshold: settings.gradeAThreshold,
          gradeBThreshold: settings.gradeBThreshold,
          gradeCThreshold: settings.gradeCThreshold,
          gradeDThreshold: settings.gradeDThreshold,
        }
      : DEFAULT_GRADE_THRESHOLDS;

    const metrics = computeResultMetrics(dto.caScore, dto.examScore, caWeight, examWeight, thresholds);
    const term = dto.term?.trim() || settings?.currentTerm || 'Term 1';
    const subject = dto.subject.trim();

    return this.prisma.result.upsert({
      where: {
        schoolId_studentId_term_subject: {
          schoolId: user.schoolId,
          studentId: student.id,
          term,
          subject,
        },
      },
      update: {
        className: student.className,
        ...metrics,
        recordedByUserId: user.userId,
      },
      create: {
        schoolId: user.schoolId,
        studentId: student.id,
        className: student.className,
        term,
        subject,
        ...metrics,
        recordedByUserId: user.userId,
      },
      include: { student: { select: { id: true, studentCode: true, fullName: true } } },
    });
  }

  async update(user: AuthenticatedUser, id: string, dto: UpdateResultDto) {
    const [existing, settings] = await Promise.all([
      this.prisma.result.findFirst({ where: { id, schoolId: user.schoolId } }),
      this.prisma.schoolSettings.findUnique({ where: { schoolId: user.schoolId } }),
    ]);
    if (!existing) throw new NotFoundException('Result record not found.');

    const caWeight = settings?.caWeight ?? 40;
    const examWeight = settings?.examWeight ?? 60;
    const thresholds = settings
      ? {
          gradeAThreshold: settings.gradeAThreshold,
          gradeBThreshold: settings.gradeBThreshold,
          gradeCThreshold: settings.gradeCThreshold,
          gradeDThreshold: settings.gradeDThreshold,
        }
      : DEFAULT_GRADE_THRESHOLDS;

    const metrics = computeResultMetrics(
      dto.caScore ?? existing.caScore,
      dto.examScore ?? existing.examScore,
      caWeight,
      examWeight,
      thresholds,
    );

    return this.prisma.result.update({
      where: { id },
      data: {
        ...(dto.subject !== undefined && { subject: dto.subject.trim() }),
        ...(dto.term !== undefined && { term: dto.term.trim() }),
        ...metrics,
        recordedByUserId: user.userId,
      },
      include: { student: { select: { id: true, studentCode: true, fullName: true } } },
    });
  }

  async remove(user: AuthenticatedUser, id: string) {
    const existing = await this.prisma.result.findFirst({
      where: { id, schoolId: user.schoolId },
    });
    if (!existing) throw new NotFoundException('Result record not found.');
    await this.prisma.result.delete({ where: { id } });
    return { deleted: true, id };
  }
}
