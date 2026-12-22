import { PaymentStatus, Role } from '@prisma/client';
import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { deriveFeeLedger } from '@/lib/domain';
import { ApiError, handleRoute, parseJsonBody } from '@/lib/http';
import { prisma } from '@/lib/prisma';
import { updatePaymentStatusSchema } from '@/lib/validators';

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(req: NextRequest, { params }: RouteContext) {
  return handleRoute(async () => {
    const user = await requireAuth(req, [Role.HEADMASTER, Role.BURSAR]);
    const { id } = await params;
    const dto = await parseJsonBody(req, updatePaymentStatusSchema);

    const existing = await prisma.payment.findFirst({ where: { id, schoolId: user.schoolId } });
    if (!existing) throw new ApiError(404, 'Payment not found.');

    const updated = await prisma.$transaction(async (tx) => {
      const nextPayment = await tx.payment.update({
        where: { id },
        data: { status: dto.status },
      });

      if (existing.feeInvoiceId && existing.status !== dto.status) {
        const invoice = await tx.feeInvoice.findUnique({ where: { id: existing.feeInvoiceId } });
        if (invoice) {
          let delta = 0;
          if (existing.status !== PaymentStatus.SUCCESSFUL && dto.status === PaymentStatus.SUCCESSFUL) {
            delta = existing.amountPesewas;
          } else if (
            existing.status === PaymentStatus.SUCCESSFUL &&
            dto.status !== PaymentStatus.SUCCESSFUL
          ) {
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

      return nextPayment;
    });

    return NextResponse.json(updated);
  });
}
