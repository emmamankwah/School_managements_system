import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PaymentStatus, Prisma } from '@prisma/client';
import * as crypto from 'crypto';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto';
import type { AuthenticatedUser } from '../../common/types/auth-user.type';
import { deriveFeeLedger, generateCode } from '../../common/utils/domain.utils';
import { PrismaService } from '../../prisma/prisma.service';
import { StudentsService } from '../students/students.service';
import { CreatePaymentDto, UpdatePaymentStatusDto } from './dto/payment.dto';

@Injectable()
export class PaymentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly studentsService: StudentsService,
    private readonly configService: ConfigService,
  ) {}

  async findAll(user: AuthenticatedUser, query: PaginationQueryDto) {
    const scopedIds = await this.studentsService.getScopedStudentIds(user);
    const where: Prisma.PaymentWhereInput = { schoolId: user.schoolId };

    if (scopedIds !== null) where.studentId = { in: scopedIds };
    if (query.term) where.term = query.term;
    if (query.status && Object.values(PaymentStatus).includes(query.status as PaymentStatus)) {
      where.status = query.status as PaymentStatus;
    }
    if (query.search?.trim()) {
      const q = query.search.trim();
      where.OR = [
        { receiptCode: { contains: q, mode: 'insensitive' } },
        { providerRef: { contains: q, mode: 'insensitive' } },
        { student: { fullName: { contains: q, mode: 'insensitive' } } },
        { student: { studentCode: { contains: q, mode: 'insensitive' } } },
      ];
    }

    const skip = (query.page - 1) * query.pageSize;
    const [data, total] = await this.prisma.$transaction([
      this.prisma.payment.findMany({
        where,
        include: {
          student: { select: { id: true, studentCode: true, fullName: true, className: true } },
          feeInvoice: { select: { id: true, invoiceCode: true, status: true } },
        },
        orderBy: [{ paidAt: 'desc' }, { createdAt: 'desc' }],
        skip,
        take: query.pageSize,
      }),
      this.prisma.payment.count({ where }),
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

  async create(user: AuthenticatedUser, dto: CreatePaymentDto) {
    const [student, settings] = await Promise.all([
      this.prisma.student.findFirst({ where: { id: dto.studentId, schoolId: user.schoolId } }),
      this.prisma.schoolSettings.findUnique({ where: { schoolId: user.schoolId } }),
    ]);

    if (!student) throw new NotFoundException('Student not found in this school.');
    if (settings && !settings.acceptedChannels.includes(dto.method)) {
      throw new BadRequestException(`Payment channel "${dto.method}" is not enabled in school settings.`);
    }

    const receiptCode = dto.receiptCode?.trim() || generateCode(settings?.receiptPrefix || 'TXN');
    const term = dto.term?.trim() || settings?.currentTerm || 'Term 1';
    const status = dto.status ?? PaymentStatus.SUCCESSFUL;

    try {
      return await this.prisma.$transaction(async (tx) => {
        if (dto.feeInvoiceId) {
          const invoice = await tx.feeInvoice.findFirst({
            where: { id: dto.feeInvoiceId, schoolId: user.schoolId, studentId: student.id },
          });
          if (!invoice) {
            throw new NotFoundException('Referenced fee invoice was not found for this student.');
          }
          if (status === PaymentStatus.SUCCESSFUL) {
            const nextLedger = deriveFeeLedger(
              invoice.amountPesewas,
              invoice.paidPesewas + dto.amountPesewas,
              undefined,
              invoice.dueDate,
            );
            await tx.feeInvoice.update({
              where: { id: invoice.id },
              data: nextLedger,
            });
          }
        }

        return tx.payment.create({
          data: {
            schoolId: user.schoolId,
            receiptCode,
            studentId: student.id,
            feeInvoiceId: dto.feeInvoiceId ?? null,
            term,
            method: dto.method,
            amountPesewas: dto.amountPesewas,
            paidAt: dto.paidAt ? new Date(dto.paidAt) : new Date(),
            status,
            providerRef: dto.providerRef?.trim() || null,
            recordedByUserId: user.userId,
          },
          include: {
            student: { select: { id: true, studentCode: true, fullName: true } },
            feeInvoice: { select: { id: true, invoiceCode: true, balancePesewas: true, status: true } },
          },
        });
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('Receipt code or provider reference already exists.');
      }
      throw error;
    }
  }

  async updateStatus(user: AuthenticatedUser, id: string, dto: UpdatePaymentStatusDto) {
    const existing = await this.prisma.payment.findFirst({
      where: { id, schoolId: user.schoolId },
    });
    if (!existing) throw new NotFoundException('Payment not found.');

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.payment.update({
        where: { id },
        data: { status: dto.status },
      });

      // Reconcile linked invoice when transitioning into or out of SUCCESSFUL
      if (existing.feeInvoiceId && existing.status !== dto.status) {
        const invoice = await tx.feeInvoice.findUnique({ where: { id: existing.feeInvoiceId } });
        if (invoice) {
          let delta = 0;
          if (existing.status !== PaymentStatus.SUCCESSFUL && dto.status === PaymentStatus.SUCCESSFUL) {
            delta = existing.amountPesewas;
          } else if (existing.status === PaymentStatus.SUCCESSFUL && dto.status !== PaymentStatus.SUCCESSFUL) {
            delta = -existing.amountPesewas;
          }
          if (delta !== 0) {
            const nextLedger = deriveFeeLedger(
              invoice.amountPesewas,
              Math.max(0, invoice.paidPesewas + delta),
              undefined,
              invoice.dueDate,
            );
            await tx.feeInvoice.update({ where: { id: invoice.id }, data: nextLedger });
          }
        }
      }

      return updated;
    });
  }

  async handlePaystackWebhook(signature: string | undefined, rawBody: Buffer | undefined, payload: Record<string, unknown>) {
    const secret = this.configService.get<string>('PAYSTACK_WEBHOOK_SECRET');
    if (!secret || !signature || !rawBody) {
      throw new UnauthorizedException('Invalid webhook signature.');
    }

    const expected = crypto.createHmac('sha512', secret).update(rawBody).digest('hex');
    const sigBuf = Buffer.from(signature, 'utf8');
    const expBuf = Buffer.from(expected, 'utf8');
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      throw new UnauthorizedException('Webhook signature verification failed.');
    }

    const event = String(payload.event ?? '');
    const data = (payload.data ?? {}) as { reference?: string };
    if (event === 'charge.success' && data.reference) {
      const payment = await this.prisma.payment.findUnique({
        where: { providerRef: data.reference },
      });
      if (payment && payment.status !== PaymentStatus.SUCCESSFUL) {
        await this.prisma.$transaction(async (tx) => {
          await tx.payment.update({
            where: { id: payment.id },
            data: { status: PaymentStatus.SUCCESSFUL, paidAt: new Date() },
          });
          if (payment.feeInvoiceId) {
            const invoice = await tx.feeInvoice.findUnique({ where: { id: payment.feeInvoiceId } });
            if (invoice) {
              const nextLedger = deriveFeeLedger(
                invoice.amountPesewas,
                invoice.paidPesewas + payment.amountPesewas,
                undefined,
                invoice.dueDate,
              );
              await tx.feeInvoice.update({ where: { id: invoice.id }, data: nextLedger });
            }
          }
        });
      }
    }

    return { received: true };
  }
}
