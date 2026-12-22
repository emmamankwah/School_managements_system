import crypto from 'node:crypto';
import { PaymentStatus } from '@prisma/client';
import { NextRequest, NextResponse } from 'next/server';
import { deriveFeeLedger } from '@/lib/domain';
import { ApiError, handleRoute } from '@/lib/http';
import { prisma } from '@/lib/prisma';

export async function POST(req: NextRequest) {
  return handleRoute(async () => {
    const secret = process.env.PAYSTACK_WEBHOOK_SECRET;
    const signature = req.headers.get('x-paystack-signature');
    const rawBody = await req.text();

    if (!secret || !signature || !rawBody) {
      throw new ApiError(401, 'Invalid webhook signature.');
    }

    const expected = crypto.createHmac('sha512', secret).update(rawBody).digest('hex');
    const sigBuf = Buffer.from(signature, 'utf8');
    const expBuf = Buffer.from(expected, 'utf8');
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      throw new ApiError(401, 'Webhook signature verification failed.');
    }

    const payload = JSON.parse(rawBody) as {
      event?: string;
      data?: { reference?: string };
    };

    if (payload.event === 'charge.success' && payload.data?.reference) {
      const payment = await prisma.payment.findUnique({
        where: { providerRef: payload.data.reference },
      });

      if (payment && payment.status !== PaymentStatus.SUCCESSFUL) {
        await prisma.$transaction(async (tx) => {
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

    return NextResponse.json({ received: true });
  });
}
