import { FeeStatus, Prisma, Role } from '@prisma/client';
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
import { createFeeSchema } from '@/lib/validators';

export async function GET(req: NextRequest) {
  return handleRoute(async () => {
    const user = await requireAuth(req, [Role.HEADMASTER, Role.BURSAR, Role.PARENT]);
    const query = parsePagination(req.nextUrl.searchParams);
    const scopedIds = await getScopedStudentIds(user);

    const where: Prisma.FeeInvoiceWhereInput = { schoolId: user.schoolId };
    if (scopedIds !== null) where.studentId = { in: scopedIds };
    if (query.className) where.className = query.className;
    if (query.term) where.term = query.term;
    if (query.status && Object.values(FeeStatus).includes(query.status as FeeStatus)) {
      where.status = query.status as FeeStatus;
    }
    if (query.search) {
      where.OR = [
        { invoiceCode: { contains: query.search, mode: 'insensitive' } },
        { student: { fullName: { contains: query.search, mode: 'insensitive' } } },
        { student: { studentCode: { contains: query.search, mode: 'insensitive' } } },
      ];
    }

    const [data, total] = await prisma.$transaction([
      prisma.feeInvoice.findMany({
        where,
        include: { student: { select: { id: true, studentCode: true, fullName: true } } },
        orderBy: { createdAt: 'desc' },
        skip: query.skip,
        take: query.pageSize,
      }),
      prisma.feeInvoice.count({ where }),
    ]);

    return NextResponse.json(buildPaginatedResponse(data, total, query.page, query.pageSize));
  });
}

export async function POST(req: NextRequest) {
  return handleRoute(async () => {
    const user = await requireAuth(req, [Role.HEADMASTER, Role.BURSAR]);
    const dto = await parseJsonBody(req, createFeeSchema);

    const [student, settings] = await Promise.all([
      prisma.student.findFirst({ where: { id: dto.studentId, schoolId: user.schoolId } }),
      prisma.schoolSettings.findUnique({ where: { schoolId: user.schoolId } }),
    ]);
    if (!student) throw new ApiError(404, 'Student not found in this school.');

    const invoiceCode = dto.invoiceCode || generateCode(settings?.invoicePrefix || 'INV');
    const term = dto.term || settings?.currentTerm || 'Term 1';
    const dueDate = dto.dueDate ? new Date(dto.dueDate) : null;
    const ledger = deriveFeeLedger(dto.amountPesewas, dto.paidPesewas ?? 0, dto.status, dueDate);

    const invoice = await prisma.feeInvoice.create({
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

    return NextResponse.json(invoice, { status: 201 });
  });
}
