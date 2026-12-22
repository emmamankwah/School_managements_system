import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PaymentStatus, Prisma, Role } from '@prisma/client';
import type { AuthenticatedUser } from '../../common/types/auth-user.type';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateReportSnapshotDto } from './dto/report-snapshot.dto';

const BURSAR_ALLOWED_TABS = new Set(['finance', 'payments']);
const MAX_SNAPSHOTS = 40;

@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService) {}

  async getAnalytics(user: AuthenticatedUser, term?: string) {
    const schoolId = user.schoolId;
    const termFilter = term ? { term } : {};

    const [feeTotals, feeByStatus, paymentByChannel] = await Promise.all([
      this.prisma.feeInvoice.aggregate({
        where: { schoolId, ...termFilter },
        _sum: { amountPesewas: true, paidPesewas: true, balancePesewas: true },
        _count: true,
      }),
      this.prisma.feeInvoice.groupBy({
        by: ['status'],
        where: { schoolId, ...termFilter },
        _count: true,
        _sum: { amountPesewas: true, paidPesewas: true, balancePesewas: true },
      }),
      this.prisma.payment.groupBy({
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

    const payments = {
      byChannel: paymentByChannel,
    };

    // Bursar is strictly restricted to Finance & Payments views
    if (user.role === Role.BURSAR) {
      return {
        scope: 'BURSAR',
        term: term ?? 'ALL',
        finance,
        payments,
      };
    }

    const [studentCount, teacherCount, attendanceByStatus, gradeDistribution, avgResult] =
      await Promise.all([
        this.prisma.student.count({ where: { schoolId } }),
        this.prisma.teacher.count({ where: { schoolId } }),
        this.prisma.attendance.groupBy({
          by: ['status'],
          where: { schoolId, ...termFilter },
          _count: true,
        }),
        this.prisma.result.groupBy({
          by: ['grade'],
          where: { schoolId, ...termFilter },
          _count: true,
        }),
        this.prisma.result.aggregate({
          where: { schoolId, ...termFilter },
          _avg: { totalScore: true },
          _count: true,
        }),
      ]);

    return {
      scope: 'HEADMASTER',
      term: term ?? 'ALL',
      executive: {
        studentCount,
        teacherCount,
        resultCount: avgResult._count,
        averageScore: Math.round((avgResult._avg.totalScore ?? 0) * 10) / 10,
      },
      academic: {
        gradeDistribution,
      },
      attendance: {
        byStatus: attendanceByStatus,
      },
      finance,
      payments,
    };
  }

  listSnapshots(user: AuthenticatedUser) {
    const where: Prisma.ReportSnapshotWhereInput = { schoolId: user.schoolId };
    if (user.role === Role.BURSAR) {
      where.tab = { in: Array.from(BURSAR_ALLOWED_TABS) };
    }
    return this.prisma.reportSnapshot.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: MAX_SNAPSHOTS,
    });
  }

  async createSnapshot(user: AuthenticatedUser, dto: CreateReportSnapshotDto) {
    if (user.role === Role.BURSAR && !BURSAR_ALLOWED_TABS.has(dto.tab)) {
      throw new ForbiddenException('Bursar may only create Finance or Payments report snapshots.');
    }

    return this.prisma.$transaction(async (tx) => {
      const created = await tx.reportSnapshot.create({
        data: {
          schoolId: user.schoolId,
          title: dto.title.trim(),
          tab: dto.tab.trim(),
          tabLabel: dto.tabLabel.trim(),
          createdByUserId: user.userId,
          createdByRole: user.role,
          summaryNote: dto.summaryNote?.trim() || null,
          filterSummary: dto.filterSummary.trim(),
          rowCount: dto.rowCount,
          filtersJson: dto.filters as Prisma.InputJsonValue,
          kpisJson: dto.kpis as Prisma.InputJsonValue,
        },
      });

      // Enforce cap of 40 snapshots per school
      const overflow = await tx.reportSnapshot.findMany({
        where: { schoolId: user.schoolId },
        orderBy: { createdAt: 'desc' },
        skip: MAX_SNAPSHOTS,
        select: { id: true },
      });
      if (overflow.length > 0) {
        await tx.reportSnapshot.deleteMany({
          where: { id: { in: overflow.map((o) => o.id) } },
        });
      }

      return created;
    });
  }

  async deleteSnapshot(user: AuthenticatedUser, id: string) {
    const existing = await this.prisma.reportSnapshot.findFirst({
      where: { id, schoolId: user.schoolId },
    });
    if (!existing) throw new NotFoundException('Report snapshot not found.');
    if (user.role === Role.BURSAR && !BURSAR_ALLOWED_TABS.has(existing.tab)) {
      throw new ForbiddenException('Bursar may only delete Finance or Payments snapshots.');
    }
    await this.prisma.reportSnapshot.delete({ where: { id } });
    return { deleted: true, id };
  }
}
