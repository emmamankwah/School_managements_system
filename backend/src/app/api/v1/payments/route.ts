import { PaymentStatus, Prisma, Role } from '@prisma/client';
import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { deriveFeeLedger, generateCode } from '@/lib/domain';
import {
  ApiError,
  buildPaginatedResponse,
  handleRoute,
  parseJsonBody,
  parsePagination,
} from '@/lib/http';
import { prisma } from '@/lib/prisma';
import { getScopedStudentIds } from '@/lib/scope';
import { createPaymentSchema } from '@/lib/validators';

export async function GET(req: NextRequest) {
  return handleRoute(async () => {
    const user = await requireAuth(req, [Role.HEADMASTER, Role.BURSAR, Role.PARENT]);
    const query = parsePagination(req.nextUrl.searchParams);
    const scopedIds = await getScopedStudentIds(user);

    const where: Prisma.PaymentWhereInput = { schoolId: user.schoolId };
    if (scopedIds !== null) where.studentId = { in: scopedIds };
    if (query.term) where.term = query.term;
    if (query.status && Object.values(PaymentStatus).includes(query.status as PaymentStatus)) {
      where.status = query.status as PaymentStatus;
    }
    if (query.search) {
      where.OR = [
        { receiptCode: { contains: query.search, mode: 'insensitive' } },
        { providerRef: { contains: query.search, mode: 'insensitive' } },
        { student: { fullName: { contains: query.search, mode: 'insensitive' } } },
        { student: { studentCode: { contains: query.search, mode: 'insensitive' } } },
      ];
    }

    const [data, total] = await prisma.$transaction([
      prisma.payment.findMany({
        where,
        include: {
          student: { select: { id: true, studentCode: true, fullName: true, className: true } },
          feeInvoice: { select: { id: true, invoiceCode: true, status: true } },
        },
        orderBy: [{ paidAt: 'desc' }, { createdAt: 'desc' }],
        skip: query.skip,
        take: query.pageSize,
      }),
      prisma.payment.count({ where }),
    ]);

    return NextResponse.json(buildPaginatedResponse(data, total, query.page, query.pageSize));
  });
}

export async function POST(req: NextRequest) {
  return handleRoute(async () => {
    const user = await requireAuth(req, [Role.HEADMASTER, Role.BURSAR]);
    const dto = await parseJsonBody(req, createPaymentSchema);

    const [student, settings] = await Promise.all([
      prisma.student.findFirst({ where: { id: dto.studentId, schoolId: user.schoolId } }),
      prisma.schoolSettings.findUnique({ where: { schoolId: user.schoolId } }),
    ]);
    if (!student) throw new ApiError(404, 'Student not found in this school.');
    if (settings && !settings.acceptedChannels.includes(dto.method)) {
      throw new ApiError(400, `Payment channel "${dto.method}" is not enabled in school settings.`);
    }

    const receiptCode = dto.receiptCode || generateCode(settings?.receiptPrefix || 'TXN');
    const term = dto.term || settings?.currentTerm || 'Term 1';
    const status = dto.status ?? PaymentStatus.SUCCESSFUL;

    const payment = await prisma.$transaction(async (tx) => {
      if (dto.feeInvoiceId) {
        const invoice = await tx.feeInvoice.findFirst({
          where: { id: dto.feeInvoiceId, schoolId: user.schoolId, studentId: student.id },
        });
        if (!invoice) {
          throw new ApiError(404, 'Referenced fee invoice was not found for this student.');
        }
        if (status === PaymentStatus.SUCCESSFUL) {
          const nextLedger = deriveFeeLedger(
            invoice.amountPesewas,
            invoice.paidPesewas + dto.amountPesewas,
            undefined,
            invoice.dueDate,
          );
          await tx.feeInvoice.update({ where: { id: invoice.id }, data: nextLedger });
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
          providerRef: dto.providerRef ?? null,
          recordedByUserId: user.userId,
        },
        include: {
          student: { select: { id: true, studentCode: true, fullName: true } },
          feeInvoice: { select: { id: true, invoiceCode: true, balancePesewas: true, status: true } },
        },
      });
    });

    return NextResponse.json(payment, { status: 201 });
  });
}
