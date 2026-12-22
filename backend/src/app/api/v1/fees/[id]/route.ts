import { Role } from '@prisma/client';
import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { deriveFeeLedger } from '@/lib/domain';
import { ApiError, handleRoute, parseJsonBody } from '@/lib/http';
import { prisma } from '@/lib/prisma';
import { updateFeeSchema } from '@/lib/validators';

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(req: NextRequest, { params }: RouteContext) {
  return handleRoute(async () => {
    const user = await requireAuth(req, [Role.HEADMASTER, Role.BURSAR]);
    const { id } = await params;
    const dto = await parseJsonBody(req, updateFeeSchema);

    const existing = await prisma.feeInvoice.findFirst({ where: { id, schoolId: user.schoolId } });
    if (!existing) throw new ApiError(404, 'Fee invoice not found.');

    const dueDate = dto.dueDate !== undefined ? new Date(dto.dueDate) : existing.dueDate;
    const ledger = deriveFeeLedger(
      dto.amountPesewas ?? existing.amountPesewas,
      dto.paidPesewas ?? existing.paidPesewas,
      dto.status,
      dueDate,
    );

    const updated = await prisma.feeInvoice.update({
      where: { id },
      data: {
        ...(dto.term !== undefined && { term: dto.term }),
        dueDate,
        ...ledger,
      },
      include: { student: { select: { id: true, studentCode: true, fullName: true } } },
    });
    return NextResponse.json(updated);
  });
}

export async function DELETE(req: NextRequest, { params }: RouteContext) {
  return handleRoute(async () => {
    const user = await requireAuth(req, [Role.HEADMASTER, Role.BURSAR]);
    const { id } = await params;
    const existing = await prisma.feeInvoice.findFirst({ where: { id, schoolId: user.schoolId } });
    if (!existing) throw new ApiError(404, 'Fee invoice not found.');
    await prisma.feeInvoice.delete({ where: { id } });
    return NextResponse.json({ deleted: true, id });
  });
}
