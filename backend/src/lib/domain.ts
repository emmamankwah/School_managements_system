import { FeeStatus, GradeLetter } from '@prisma/client';

export interface GradeThresholdConfig {
  gradeAThreshold: number;
  gradeBThreshold: number;
  gradeCThreshold: number;
  gradeDThreshold: number;
}

export interface SettingsDiffItem {
  field: string;
  from: string;
  to: string;
}

export const DEFAULT_GRADE_THRESHOLDS: GradeThresholdConfig = {
  gradeAThreshold: 80,
  gradeBThreshold: 70,
  gradeCThreshold: 60,
  gradeDThreshold: 50,
};

export function computeGrade(
  totalScore: number,
  thresholds: GradeThresholdConfig = DEFAULT_GRADE_THRESHOLDS,
): GradeLetter {
  const score = Number.isFinite(totalScore) ? totalScore : 0;
  if (score >= thresholds.gradeAThreshold) return GradeLetter.A;
  if (score >= thresholds.gradeBThreshold) return GradeLetter.B;
  if (score >= thresholds.gradeCThreshold) return GradeLetter.C;
  if (score >= thresholds.gradeDThreshold) return GradeLetter.D;
  return GradeLetter.E;
}

export function computeResultMetrics(
  rawCa: number,
  rawExam: number,
  caWeight: number,
  examWeight: number,
  thresholds: GradeThresholdConfig = DEFAULT_GRADE_THRESHOLDS,
) {
  const caScore = Math.min(caWeight, Math.max(0, Number.isFinite(rawCa) ? rawCa : 0));
  const examScore = Math.min(examWeight, Math.max(0, Number.isFinite(rawExam) ? rawExam : 0));
  const totalScore = Math.round((caScore + examScore) * 10) / 10;
  const grade = computeGrade(totalScore, thresholds);
  return { caScore, examScore, totalScore, grade };
}

export function deriveFeeLedger(
  amountPesewas: number,
  paidPesewas: number,
  explicitStatus?: FeeStatus,
  dueDate?: Date | null,
) {
  const safeAmount = Math.max(0, Math.round(amountPesewas));
  const safePaid = Math.max(0, Math.round(paidPesewas));
  const balancePesewas = Math.max(0, safeAmount - safePaid);

  if (explicitStatus === FeeStatus.WAIVED) {
    return {
      amountPesewas: safeAmount,
      paidPesewas: safePaid,
      balancePesewas: 0,
      status: FeeStatus.WAIVED,
    };
  }

  let status: FeeStatus;
  if (safeAmount > 0 && balancePesewas === 0) {
    status = FeeStatus.PAID;
  } else if (safePaid > 0 && balancePesewas > 0) {
    status = FeeStatus.PART_PAID;
  } else if (
    explicitStatus === FeeStatus.OVERDUE ||
    (dueDate && dueDate.getTime() < Date.now() && balancePesewas > 0)
  ) {
    status = FeeStatus.OVERDUE;
  } else {
    status = FeeStatus.UNPAID;
  }

  return { amountPesewas: safeAmount, paidPesewas: safePaid, balancePesewas, status };
}

export function hasSafeWhiteTextContrast(hex: string): boolean {
  if (typeof hex !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(hex.trim())) {
    return false;
  }
  const clean = hex.trim().slice(1);
  const channels = [0, 2, 4].map((offset) => {
    const s = parseInt(clean.slice(offset, offset + 2), 16) / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  const lum = 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
  const ratio = 1.05 / (lum + 0.05);
  return ratio >= 4.2;
}

export function validateGradeThresholds(t: GradeThresholdConfig): boolean {
  return (
    t.gradeAThreshold < 100 &&
    t.gradeAThreshold > t.gradeBThreshold &&
    t.gradeBThreshold > t.gradeCThreshold &&
    t.gradeCThreshold > t.gradeDThreshold &&
    t.gradeDThreshold > 0
  );
}

export function diffRecordChanges(
  previous: Record<string, unknown>,
  next: Record<string, unknown>,
  fields: readonly string[],
): SettingsDiffItem[] {
  const diffs: SettingsDiffItem[] = [];
  for (const field of fields) {
    const fromVal = previous[field];
    const toVal = next[field];
    const fromStr = Array.isArray(fromVal) ? fromVal.join(', ') : String(fromVal ?? '');
    const toStr = Array.isArray(toVal) ? toVal.join(', ') : String(toVal ?? '');
    if (fromStr !== toStr) {
      diffs.push({ field, from: fromStr, to: toStr });
    }
  }
  return diffs;
}

export function generateCode(prefix: string): string {
  const clean = prefix.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 6) || 'ID';
  const ts = Date.now().toString(36).toUpperCase().slice(-5);
  const rand = Math.random().toString(36).slice(2, 5).toUpperCase();
  return `${clean}-${ts}${rand}`;
}

export function gradeRemark(grade: GradeLetter | string): string {
  switch (String(grade).toUpperCase()) {
    case 'A':
      return 'Excellent';
    case 'B':
      return 'Very Good';
    case 'C':
      return 'Good';
    case 'D':
      return 'Credit / Pass';
    default:
      return 'Needs Improvement';
  }
}

export function formatOrdinal(rank: number): string {
  const n = Math.max(1, Math.floor(rank));
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
  switch (n % 10) {
    case 1:
      return `${n}st`;
    case 2:
      return `${n}nd`;
    case 3:
      return `${n}rd`;
    default:
      return `${n}th`;
  }
}
