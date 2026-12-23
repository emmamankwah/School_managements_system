import { Prisma, Role } from '@prisma/client';
import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import {
  computeGrade,
  diffRecordChanges,
  hasSafeWhiteTextContrast,
  validateGradeThresholds,
} from '@/lib/domain';
import { ApiError, handleRoute, parseJsonBody } from '@/lib/http';
import { prisma } from '@/lib/prisma';
import { updateSettingsSchema } from '@/lib/validators';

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

export async function GET(req: NextRequest) {
  return handleRoute(async () => {
    const user = await requireAuth(req);
    const school = await prisma.school.findUnique({
      where: { id: user.schoolId },
      include: { settings: true },
    });
    if (!school || !school.settings) {
      throw new ApiError(404, 'School settings not found.');
    }

    return NextResponse.json({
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
        logoUrl: school.logoUrl,
      },
      settings: school.settings,
    });
  });
}

export async function PATCH(req: NextRequest) {
  return handleRoute(async () => {
    const user = await requireAuth(req, [Role.HEADMASTER]);
    const dto = await parseJsonBody(req, updateSettingsSchema);

    const school = await prisma.school.findUnique({
      where: { id: user.schoolId },
      include: { settings: true },
    });
    if (!school || !school.settings) {
      throw new ApiError(404, 'School settings not found.');
    }

    const current = school.settings;

    if (dto.brandColor !== undefined && !hasSafeWhiteTextContrast(dto.brandColor)) {
      throw new ApiError(
        400,
        'Brand color must have at least 4.2:1 contrast ratio against white text.',
      );
    }

    const nextCa = dto.caWeight ?? current.caWeight;
    const nextExam = dto.examWeight ?? current.examWeight;
    if (nextCa + nextExam !== 100) {
      throw new ApiError(400, 'CA weight and Exam weight must total exactly 100.');
    }

    const nextThresholds = {
      gradeAThreshold: dto.gradeAThreshold ?? current.gradeAThreshold,
      gradeBThreshold: dto.gradeBThreshold ?? current.gradeBThreshold,
      gradeCThreshold: dto.gradeCThreshold ?? current.gradeCThreshold,
      gradeDThreshold: dto.gradeDThreshold ?? current.gradeDThreshold,
    };
    if (!validateGradeThresholds(nextThresholds)) {
      throw new ApiError(
        400,
        'Grade thresholds must be strictly descending between 100 and 0 (100 > A > B > C > D > 0).',
      );
    }

    const thresholdsChanged =
      nextThresholds.gradeAThreshold !== current.gradeAThreshold ||
      nextThresholds.gradeBThreshold !== current.gradeBThreshold ||
      nextThresholds.gradeCThreshold !== current.gradeCThreshold ||
      nextThresholds.gradeDThreshold !== current.gradeDThreshold;

    const result = await prisma.$transaction(async (tx) => {
      const updatedSchool = await tx.school.update({
        where: { id: user.schoolId },
        data: {
          ...(dto.schoolName !== undefined && { schoolName: dto.schoolName }),
          ...(dto.location !== undefined && { location: dto.location }),
          ...(dto.motto !== undefined && { motto: dto.motto }),
          ...(dto.contactEmail !== undefined && { contactEmail: dto.contactEmail }),
          ...(dto.contactPhone !== undefined && { contactPhone: dto.contactPhone }),
          ...(dto.headmasterName !== undefined && { headmasterName: dto.headmasterName }),
          ...(dto.bursarName !== undefined && { bursarName: dto.bursarName }),
          ...(dto.brandColor !== undefined && { brandColor: dto.brandColor }),
        },
      });

      const updatedSettings = await tx.schoolSettings.update({
        where: { schoolId: user.schoolId },
        data: {
          ...(dto.academicYear !== undefined && { academicYear: dto.academicYear }),
          ...(dto.currentTerm !== undefined && { currentTerm: dto.currentTerm }),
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
          ...(dto.momoProvider !== undefined && { momoProvider: dto.momoProvider }),
          ...(dto.momoMerchantId !== undefined && { momoMerchantId: dto.momoMerchantId }),
          ...(dto.invoicePrefix !== undefined && { invoicePrefix: dto.invoicePrefix }),
          ...(dto.receiptPrefix !== undefined && { receiptPrefix: dto.receiptPrefix }),
          ...(dto.lateFeePenaltyPercent !== undefined && {
            lateFeePenaltyPercent: dto.lateFeePenaltyPercent,
          }),
          ...(dto.compactMode !== undefined && { compactMode: dto.compactMode }),
          ...(dto.rowsPerPageDefault !== undefined && {
            rowsPerPageDefault: dto.rowsPerPageDefault,
          }),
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
        },
      });

      let regradedCount = 0;
      if (thresholdsChanged) {
        const existingResults = await tx.result.findMany({
          where: { schoolId: user.schoolId },
          select: { id: true, totalScore: true, grade: true },
        });
        for (const row of existingResults) {
          const nextGrade = computeGrade(row.totalScore, nextThresholds);
          if (nextGrade !== row.grade) {
            await tx.result.update({ where: { id: row.id }, data: { grade: nextGrade } });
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

    return NextResponse.json(result);
  });
}
