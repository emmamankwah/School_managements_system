import { BadRequestException } from '@nestjs/common';
import { GradeLetter, Role } from '@prisma/client';
import type { AuthenticatedUser } from '../../common/types/auth-user.type';
import { PrismaService } from '../../prisma/prisma.service';
import { SettingsService } from './settings.service';

describe('SettingsService', () => {
  const headmaster: AuthenticatedUser = {
    userId: 'u-1',
    schoolId: 's-1',
    institutionCode: 'adom.edupulse.gh',
    email: 'headmaster@adom.edupulse.gh',
    fullName: 'Dr. Ama Ofori',
    role: Role.HEADMASTER,
  };

  const baseSchool = {
    id: 's-1',
    institutionCode: 'adom.edupulse.gh',
    schoolName: 'Adom Academy',
    location: 'Accra · Ghana',
    motto: 'Excellence',
    contactEmail: 'hello@adom.edupulse.gh',
    contactPhone: '+233 30 255 0182',
    headmasterName: 'Dr. Ama Ofori',
    bursarName: 'Akosua Owusu',
    brandColor: '#3177df',
    settings: {
      id: 'set-1',
      schoolId: 's-1',
      academicYear: '2026/27',
      currentTerm: 'Term 1',
      terms: ['Term 1', 'Term 2', 'Term 3'],
      caWeight: 40,
      examWeight: 60,
      gradeAThreshold: 80,
      gradeBThreshold: 70,
      gradeCThreshold: 60,
      gradeDThreshold: 50,
      currencyCode: 'GHS',
      defaultTermFeePesewas: 125000,
      paymentGraceDays: 14,
      allowPartPayment: true,
      acceptedChannels: ['MOBILE_MONEY'],
      momoProvider: 'MTN MoMo',
      momoMerchantId: 'MOMO-1',
      invoicePrefix: 'INV',
      receiptPrefix: 'TXN',
      lateFeePenaltyPercent: 5,
      compactMode: false,
      rowsPerPageDefault: 25,
      enableCsvExport: true,
      portalNotice: '',
      smsFeeReminders: true,
      smsAttendanceAlerts: true,
      emailWeeklyDigest: false,
      portalMaintenanceLock: false,
    },
  };

  it('rejects CA + Exam weights that do not total 100', async () => {
    const prisma = {
      school: { findUnique: jest.fn().mockResolvedValue(baseSchool) },
    } as unknown as PrismaService;
    const service = new SettingsService(prisma);

    await expect(
      service.updateSettings(headmaster, { caWeight: 50, examWeight: 60 }),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects low-contrast brand colors', async () => {
    const prisma = {
      school: { findUnique: jest.fn().mockResolvedValue(baseSchool) },
    } as unknown as PrismaService;
    const service = new SettingsService(prisma);

    await expect(
      service.updateSettings(headmaster, { brandColor: '#ffff99' }),
    ).rejects.toThrow(BadRequestException);
  });

  it('re-grades existing results and writes audit log when grade thresholds change', async () => {
    const txResultUpdate = jest.fn().mockResolvedValue({});
    const txAuditCreate = jest.fn().mockResolvedValue({});

    const prisma = {
      school: { findUnique: jest.fn().mockResolvedValue(baseSchool) },
      $transaction: jest.fn(async (cb) =>
        cb({
          school: { update: jest.fn().mockResolvedValue(baseSchool) },
          schoolSettings: {
            update: jest.fn().mockResolvedValue({
              ...baseSchool.settings,
              gradeAThreshold: 75,
            }),
          },
          result: {
            findMany: jest.fn().mockResolvedValue([
              { id: 'r-1', totalScore: 78, grade: GradeLetter.B },
              { id: 'r-2', totalScore: 86, grade: GradeLetter.A },
            ]),
            update: txResultUpdate,
          },
          settingsAuditLog: {
            create: txAuditCreate,
          },
        }),
      ),
    } as unknown as PrismaService;

    const service = new SettingsService(prisma);
    const res = await service.updateSettings(headmaster, {
      gradeAThreshold: 75,
      section: 'academic',
    });

    expect(res.regradedCount).toBe(1);
    expect(txResultUpdate).toHaveBeenCalledWith({
      where: { id: 'r-1' },
      data: { grade: GradeLetter.A },
    });
    expect(txAuditCreate).toHaveBeenCalledTimes(1);
  });
});
