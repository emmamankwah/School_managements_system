import { PaymentStatus, Role, SchoolStatus } from '@prisma/client';
import { NextRequest, NextResponse } from 'next/server';
import { NO_STORE_HEADERS, requireAuth } from '@/lib/auth';
import { handleRoute } from '@/lib/http';
import { prisma } from '@/lib/prisma';

const PLATFORM_HQ_CODE = 'platform.edupulse.gh';

export async function GET(req: NextRequest) {
  return handleRoute(async () => {
    await requireAuth(req, [Role.SUPER_ADMIN]);

    const tenantSchoolFilter = { institutionCode: { not: PLATFORM_HQ_CODE } };

    const [
      schoolGroups,
      userRoleGroups,
      activeUsersCount,
      verifiedUsersCount,
      studentsCount,
      teachersCount,
      feeAgg,
      paymentCount,
      recentSchools,
      recentAudits,
    ] = await Promise.all([
      prisma.school.groupBy({
        by: ['status'],
        where: tenantSchoolFilter,
        _count: { _all: true },
      }),
      prisma.user.groupBy({
        by: ['role'],
        _count: { _all: true },
      }),
      prisma.user.count({ where: { isActive: true } }),
      prisma.user.count({ where: { emailVerifiedAt: { not: null } } }),
      prisma.student.count(),
      prisma.teacher.count(),
      prisma.feeInvoice.aggregate({
        _sum: {
          amountPesewas: true,
          paidPesewas: true,
          balancePesewas: true,
        },
      }),
      prisma.payment.count({ where: { status: PaymentStatus.SUCCESSFUL } }),
      prisma.school.findMany({
        where: tenantSchoolFilter,
        orderBy: { createdAt: 'desc' },
        take: 6,
        select: {
          id: true,
          institutionCode: true,
          schoolName: true,
          location: true,
          status: true,
          contactEmail: true,
          headmasterName: true,
          createdAt: true,
          _count: {
            select: {
              users: true,
              students: true,
              teachers: true,
            },
          },
        },
      }),
      prisma.settingsAuditLog.findMany({
        orderBy: { createdAt: 'desc' },
        take: 10,
        select: {
          id: true,
          createdAt: true,
          actorName: true,
          actorRole: true,
          section: true,
          summary: true,
          school: {
            select: {
              id: true,
              schoolName: true,
              institutionCode: true,
            },
          },
        },
      }),
    ]);

    const schoolCounts = {
      total: 0,
      active: 0,
      suspended: 0,
      pending: 0,
    };
    for (const g of schoolGroups) {
      schoolCounts.total += g._count._all;
      if (g.status === SchoolStatus.ACTIVE) schoolCounts.active = g._count._all;
      if (g.status === SchoolStatus.SUSPENDED) schoolCounts.suspended = g._count._all;
      if (g.status === SchoolStatus.PENDING) schoolCounts.pending = g._count._all;
    }

    const byRole: Record<string, number> = {};
    let totalUsers = 0;
    for (const g of userRoleGroups) {
      byRole[g.role] = g._count._all;
      totalUsers += g._count._all;
    }

    return NextResponse.json(
      {
        schools: schoolCounts,
        users: {
          total: totalUsers,
          active: activeUsersCount,
          verified: verifiedUsersCount,
          byRole,
        },
        students: studentsCount,
        teachers: teachersCount,
        finance: {
          totalBilledPesewas: feeAgg._sum.amountPesewas ?? 0,
          totalCollectedPesewas: feeAgg._sum.paidPesewas ?? 0,
          totalOutstandingPesewas: feeAgg._sum.balancePesewas ?? 0,
          successfulPaymentsCount: paymentCount,
        },
        recentSchools,
        recentAudits,
      },
      { headers: NO_STORE_HEADERS },
    );
  });
}
