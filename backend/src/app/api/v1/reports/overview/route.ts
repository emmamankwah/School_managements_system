import { PaymentStatus, Role } from '@prisma/client';
import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { handleRoute } from '@/lib/http';
import { prisma } from '@/lib/prisma';

export async function GET(req: NextRequest) {
  return handleRoute(async () => {
    const user = await requireAuth(req, [Role.HEADMASTER, Role.BURSAR]);
    const term = req.nextUrl.searchParams.get('term')?.trim() || undefined;
    const schoolId = user.schoolId;
    const termFilter = term ? { term } : {};

    const [feeTotals, feeByStatus, paymentByChannel] = await Promise.all([
      prisma.feeInvoice.aggregate({
        where: { schoolId, ...termFilter },
        _sum: { amountPesewas: true, paidPesewas: true, balancePesewas: true },
        _count: true,
      }),
      prisma.feeInvoice.groupBy({
        by: ['status'],
        where: { schoolId, ...termFilter },
        _count: true,
        _sum: { amountPesewas: true, paidPesewas: true, balancePesewas: true },
      }),
      prisma.payment.groupBy({
        by: ['method'],
        where: { schoolId, status: PaymentStatus.SUCCESSFUL, ...termFilter },
        _count: true,
        _sum: { amountPesewas: true },
      }),
    ]);

    const expectedPesewas = feeTotals._sum.amountPesewas ?? 0;
    const collectedPesewas = feeTotals._sum.paidPesewas ?? 0;
    const outstandingPesewas = feeTotals._sum.balancePesewas ?? 0;
    const collectionRatePercent =
      expectedPesewas > 0 ? Math.round((collectedPesewas / expectedPesewas) * 1000) / 10 : 0;

    const finance = {
      invoiceCount: feeTotals._count,
      expectedPesewas,
      collectedPesewas,
      outstandingPesewas,
      collectionRatePercent,
      byStatus: feeByStatus,
    };

    const payments = { byChannel: paymentByChannel };

    if (user.role === Role.BURSAR) {
      return NextResponse.json({
        scope: 'BURSAR',
        term: term ?? 'ALL',
        finance,
        payments,
      });
    }

    const [studentCount, teacherCount, attendanceByStatus, gradeDistribution, avgResult] =
      await Promise.all([
        prisma.student.count({ where: { schoolId } }),
        prisma.teacher.count({ where: { schoolId } }),
        prisma.attendance.groupBy({
          by: ['status'],
          where: { schoolId, ...termFilter },
          _count: true,
        }),
        prisma.result.groupBy({
          by: ['grade'],
          where: { schoolId, ...termFilter },
          _count: true,
        }),
        prisma.result.aggregate({
          where: { schoolId, ...termFilter },
          _avg: { totalScore: true },
          _count: true,
        }),
      ]);

    return NextResponse.json({
      scope: 'HEADMASTER',
      term: term ?? 'ALL',
      executive: {
        studentCount,
        teacherCount,
        resultCount: avgResult._count,
        averageScore: Math.round((avgResult._avg.totalScore ?? 0) * 10) / 10,
      },
      academic: { gradeDistribution },
      attendance: { byStatus: attendanceByStatus },
      finance,
      payments,
    });
  });
}
