import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { AuthenticatedUser } from '../../common/types/auth-user.type';
import {
  computeGrade,
  diffRecordChanges,
  hasSafeWhiteTextContrast,
  validateGradeThresholds,
} from '../../common/utils/domain.utils';
import { PrismaService } from '../../prisma/prisma.service';
import { UpdateSchoolSettingsDto } from './dto/settings.dto';

const PROFILE_FIELDS = [
  'schoolName',
  'location',
  'motto',
  'contactEmail',
  'contactPhone',
  'headmasterName',
  'bursarName',
  'brandColor',
] as const;

const SETTINGS_FIELDS = [
  'academicYear',
  'currentTerm',
  'terms',
  'caWeight',
  'examWeight',
  'gradeAThreshold',
  'gradeBThreshold',
  'gradeCThreshold',
  'gradeDThreshold',
  'currencyCode',
  'defaultTermFeePesewas',
  'paymentGraceDays',
  'allowPartPayment',
  'acceptedChannels',
  'momoProvider',
  'momoMerchantId',
  'invoicePrefix',
  'receiptPrefix',
  'lateFeePenaltyPercent',
  'compactMode',
  'rowsPerPageDefault',
  'enableCsvExport',
  'portalNotice',
  'smsFeeReminders',
  'smsAttendanceAlerts',
  'emailWeeklyDigest',
  'portalMaintenanceLock',
] as const;

@Injectable()
export class SettingsService {
  constructor(private readonly prisma: PrismaService) {}

  async getSettings(user: AuthenticatedUser) {
    const school = await this.prisma.school.findUnique({
      where: { id: user.schoolId },
      include: { settings: true },
    });
    if (!school || !school.settings) {
      throw new NotFoundException('School settings not found.');
    }

    return {
      profile: {
        schoolName: school.schoolName,
        location: school.location,
        institutionCode: school.institutionCode,
        motto: school.motto,
        contactEmail: school.contactEmail,
        contactPhone: school.contactPhone,
        headmasterName: school.headmasterName,
        bursarName: school.bursarName,
        brandColor: school.brandColor,
      },
      settings: school.settings,
    };
  }

  async updateSettings(user: AuthenticatedUser, dto: UpdateSchoolSettingsDto) {
    const school = await this.prisma.school.findUnique({
      where: { id: user.schoolId },
      include: { settings: true },
    });
    if (!school || !school.settings) {
      throw new NotFoundException('School settings not found.');
    }

    const current = school.settings;

    // 1. Validate WCAG brand contrast (>= 4.2:1 against white)
    if (dto.brandColor !== undefined && !hasSafeWhiteTextContrast(dto.brandColor)) {
      throw new BadRequestException(
        'Brand color must have at least 4.2:1 contrast ratio against white text.',
      );
    }

    // 2. Validate CA + Exam weights equal 100
    const nextCa = dto.caWeight ?? current.caWeight;
    const nextExam = dto.examWeight ?? current.examWeight;
    if (nextCa + nextExam !== 100) {
      throw new BadRequestException('CA weight and Exam weight must total exactly 100.');
    }

    // 3. Validate strictly descending grade thresholds (100 > A > B > C > D > 0)
    const nextThresholds = {
      gradeAThreshold: dto.gradeAThreshold ?? current.gradeAThreshold,
      gradeBThreshold: dto.gradeBThreshold ?? current.gradeBThreshold,
      gradeCThreshold: dto.gradeCThreshold ?? current.gradeCThreshold,
      gradeDThreshold: dto.gradeDThreshold ?? current.gradeDThreshold,
    };
    if (!validateGradeThresholds(nextThresholds)) {
      throw new BadRequestException(
        'Grade thresholds must be strictly descending between 100 and 0 (100 > A > B > C > D > 0).',
      );
    }

    const thresholdsChanged =
      nextThresholds.gradeAThreshold !== current.gradeAThreshold ||
      nextThresholds.gradeBThreshold !== current.gradeBThreshold ||
      nextThresholds.gradeCThreshold !== current.gradeCThreshold ||
      nextThresholds.gradeDThreshold !== current.gradeDThreshold;

    const profileUpdate: Prisma.SchoolUpdateInput = {
      ...(dto.schoolName !== undefined && { schoolName: dto.schoolName.trim() }),
      ...(dto.location !== undefined && { location: dto.location.trim() }),
      ...(dto.motto !== undefined && { motto: dto.motto.trim() }),
      ...(dto.contactEmail !== undefined && { contactEmail: dto.contactEmail.trim() }),
      ...(dto.contactPhone !== undefined && { contactPhone: dto.contactPhone.trim() }),
      ...(dto.headmasterName !== undefined && { headmasterName: dto.headmasterName.trim() }),
      ...(dto.bursarName !== undefined && { bursarName: dto.bursarName.trim() }),
      ...(dto.brandColor !== undefined && { brandColor: dto.brandColor.trim() }),
    };

    const settingsUpdate: Prisma.SchoolSettingsUpdateInput = {
      ...(dto.academicYear !== undefined && { academicYear: dto.academicYear.trim() }),
      ...(dto.currentTerm !== undefined && { currentTerm: dto.currentTerm.trim() }),
      ...(dto.terms !== undefined && { terms: dto.terms }),
      ...(dto.termStartDate !== undefined && { termStartDate: new Date(dto.termStartDate) }),
      ...(dto.termEndDate !== undefined && { termEndDate: new Date(dto.termEndDate) }),
      ...(dto.caWeight !== undefined && { caWeight: dto.caWeight }),
      ...(dto.examWeight !== undefined && { examWeight: dto.examWeight }),
      ...(dto.gradeAThreshold !== undefined && { gradeAThreshold: dto.gradeAThreshold }),
      ...(dto.gradeBThreshold !== undefined && { gradeBThreshold: dto.gradeBThreshold }),
      ...(dto.gradeCThreshold !== undefined && { gradeCThreshold: dto.gradeCThreshold }),
      ...(dto.gradeDThreshold !== undefined && { gradeDThreshold: dto.gradeDThreshold }),
      ...(dto.currencyCode !== undefined && { currencyCode: dto.currencyCode }),
      ...(dto.defaultTermFeePesewas !== undefined && {
        defaultTermFeePesewas: dto.defaultTermFeePesewas,
      }),
      ...(dto.paymentGraceDays !== undefined && { paymentGraceDays: dto.paymentGraceDays }),
      ...(dto.allowPartPayment !== undefined && { allowPartPayment: dto.allowPartPayment }),
      ...(dto.acceptedChannels !== undefined && { acceptedChannels: dto.acceptedChannels }),
      ...(dto.momoProvider !== undefined && { momoProvider: dto.momoProvider.trim() }),
      ...(dto.momoMerchantId !== undefined && { momoMerchantId: dto.momoMerchantId.trim() }),
      ...(dto.invoicePrefix !== undefined && { invoicePrefix: dto.invoicePrefix.trim() }),
      ...(dto.receiptPrefix !== undefined && { receiptPrefix: dto.receiptPrefix.trim() }),
      ...(dto.lateFeePenaltyPercent !== undefined && {
        lateFeePenaltyPercent: dto.lateFeePenaltyPercent,
      }),
      ...(dto.compactMode !== undefined && { compactMode: dto.compactMode }),
      ...(dto.rowsPerPageDefault !== undefined && { rowsPerPageDefault: dto.rowsPerPageDefault }),
      ...(dto.enableCsvExport !== undefined && { enableCsvExport: dto.enableCsvExport }),
      ...(dto.portalNotice !== undefined && { portalNotice: dto.portalNotice.trim() }),
      ...(dto.smsFeeReminders !== undefined && { smsFeeReminders: dto.smsFeeReminders }),
      ...(dto.smsAttendanceAlerts !== undefined && {
        smsAttendanceAlerts: dto.smsAttendanceAlerts,
      }),
      ...(dto.emailWeeklyDigest !== undefined && { emailWeeklyDigest: dto.emailWeeklyDigest }),
      ...(dto.portalMaintenanceLock !== undefined && {
        portalMaintenanceLock: dto.portalMaintenanceLock,
      }),
    };

    return this.prisma.$transaction(async (tx) => {
      const updatedSchool = await tx.school.update({
        where: { id: user.schoolId },
        data: profileUpdate,
      });

      const updatedSettings = await tx.schoolSettings.update({
        where: { schoolId: user.schoolId },
        data: settingsUpdate,
      });

      // Atomically recalculate existing result grades when grade thresholds change
      let regradedCount = 0;
      if (thresholdsChanged) {
        const existingResults = await tx.result.findMany({
          where: { schoolId: user.schoolId },
          select: { id: true, totalScore: true, grade: true },
        });
        for (const row of existingResults) {
          const nextGrade = computeGrade(row.totalScore, nextThresholds);
          if (nextGrade !== row.grade) {
            await tx.result.update({
              where: { id: row.id },
              data: { grade: nextGrade },
            });
            regradedCount += 1;
          }
        }
      }

      const changes = [
        ...diffRecordChanges(
          school as unknown as Record<string, unknown>,
          updatedSchool as unknown as Record<string, unknown>,
          PROFILE_FIELDS,
        ),
        ...diffRecordChanges(
          current as unknown as Record<string, unknown>,
          updatedSettings as unknown as Record<string, unknown>,
          SETTINGS_FIELDS,
        ),
      ];

      if (changes.length > 0) {
        await tx.settingsAuditLog.create({
          data: {
            schoolId: user.schoolId,
            actorUserId: user.userId,
            actorName: user.fullName,
            actorRole: user.role,
            section: dto.section ?? 'general',
            summary: `Updated ${changes.length} setting(s)${regradedCount ? ` and re-graded ${regradedCount} result(s)` : ''}`,
            changesJson: changes as unknown as Prisma.InputJsonValue,
          },
        });
      }

      return {
        profile: {
          schoolName: updatedSchool.schoolName,
          location: updatedSchool.location,
          institutionCode: updatedSchool.institutionCode,
          motto: updatedSchool.motto,
          contactEmail: updatedSchool.contactEmail,
          contactPhone: updatedSchool.contactPhone,
          headmasterName: updatedSchool.headmasterName,
          bursarName: updatedSchool.bursarName,
          brandColor: updatedSchool.brandColor,
        },
        settings: updatedSettings,
        regradedCount,
        changesRecorded: changes.length,
      };
    });
  }

  getAuditTrail(user: AuthenticatedUser) {
    return this.prisma.settingsAuditLog.findMany({
      where: { schoolId: user.schoolId },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
  }
}
