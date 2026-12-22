import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { FeeStatus, Prisma } from '@prisma/client';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto';
import type { AuthenticatedUser } from '../../common/types/auth-user.type';
import { deriveFeeLedger, generateCode } from '../../common/utils/domain.utils';
import { PrismaService } from '../../prisma/prisma.service';
import { StudentsService } from '../students/students.service';
import { CreateFeeDto, UpdateFeeDto } from './dto/fee.dto';

@Injectable()
export class FeesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly studentsService: StudentsService,
  ) {}

  async findAll(user: AuthenticatedUser, query: PaginationQueryDto) {
    const scopedIds = await this.studentsService.getScopedStudentIds(user);
    const where: Prisma.FeeInvoiceWhereInput = { schoolId: user.schoolId };

    if (scopedIds !== null) where.studentId = { in: scopedIds };
    if (query.className) where.className = query.className;
    if (query.term) where.term = query.term;
    if (query.status && Object.values(FeeStatus).includes(query.status as FeeStatus)) {
      where.status = query.status as FeeStatus;
    }
    if (query.search?.trim()) {
      const q = query.search.trim();
      where.OR = [
        { invoiceCode: { contains: q, mode: 'insensitive' } },
        { student: { fullName: { contains: q, mode: 'insensitive' } } },
        { student: { studentCode: { contains: q, mode: 'insensitive' } } },
      ];
    }

    const skip = (query.page - 1) * query.pageSize;
    const [data, total] = await this.prisma.$transaction([
      this.prisma.feeInvoice.findMany({
        where,
        include: { student: { select: { id: true, studentCode: true, fullName: true } } },
        orderBy: { createdAt: 'desc' },
        skip,
        take: query.pageSize,
      }),
      this.prisma.feeInvoice.count({ where }),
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

  async create(user: AuthenticatedUser, dto: CreateFeeDto) {
    const [student, settings] = await Promise.all([
      this.prisma.student.findFirst({ where: { id: dto.studentId, schoolId: user.schoolId } }),
      this.prisma.schoolSettings.findUnique({ where: { schoolId: user.schoolId } }),
    ]);

    if (!student) throw new NotFoundException('Student not found in this school.');

    const prefix = settings?.invoicePrefix || 'INV';
    const invoiceCode = dto.invoiceCode?.trim() || generateCode(prefix);
    const term = dto.term?.trim() || settings?.currentTerm || 'Term 1';
    const dueDate = dto.dueDate ? new Date(dto.dueDate) : null;
    const ledger = deriveFeeLedger(dto.amountPesewas, dto.paidPesewas ?? 0, dto.status, dueDate);

    try {
      return await this.prisma.feeInvoice.create({
        data: {
          schoolId: user.schoolId,
          invoiceCode,
          studentId: student.id,
          className: student.className,
          term,
          ...ledger,
          dueDate,
        },
        include: { student: { select: { id: true, studentCode: true, fullName: true } } },
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException(`Invoice code "${invoiceCode}" already exists.`);
      }
      throw error;
    }
  }

  async update(user: AuthenticatedUser, id: string, dto: UpdateFeeDto) {
    const existing = await this.prisma.feeInvoice.findFirst({
      where: { id, schoolId: user.schoolId },
    });
    if (!existing) throw new NotFoundException('Fee invoice not found.');

    const dueDate = dto.dueDate !== undefined ? new Date(dto.dueDate) : existing.dueDate;
    const ledger = deriveFeeLedger(
      dto.amountPesewas ?? existing.amountPesewas,
      dto.paidPesewas ?? existing.paidPesewas,
      dto.status,
      dueDate,
    );

    return this.prisma.feeInvoice.update({
      where: { id },
      data: {
        ...(dto.term !== undefined && { term: dto.term.trim() }),
        dueDate,
        ...ledger,
      },
      include: { student: { select: { id: true, studentCode: true, fullName: true } } },
    });
  }

  async remove(user: AuthenticatedUser, id: string) {
    const existing = await this.prisma.feeInvoice.findFirst({
      where: { id, schoolId: user.schoolId },
    });
    if (!existing) throw new NotFoundException('Fee invoice not found.');
    await this.prisma.feeInvoice.delete({ where: { id } });
    return { deleted: true, id };
  }
}
