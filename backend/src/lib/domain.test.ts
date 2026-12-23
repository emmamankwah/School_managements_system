import { FeeStatus, GradeLetter } from '@prisma/client';
import { describe, expect, it } from 'vitest';
import {
  computeGrade,
  computeResultMetrics,
  deriveFeeLedger,
  diffRecordChanges,
  formatOrdinal,
  gradeRemark,
  hasSafeWhiteTextContrast,
  validateGradeThresholds,
} from './domain';

describe('domain business rules', () => {
  it('computes letter grades using default thresholds', () => {
    expect(computeGrade(85)).toBe(GradeLetter.A);
    expect(computeGrade(72)).toBe(GradeLetter.B);
    expect(computeGrade(64)).toBe(GradeLetter.C);
    expect(computeGrade(54)).toBe(GradeLetter.D);
    expect(computeGrade(44)).toBe(GradeLetter.E);
  });

  it('clamps CA and Exam scores to configured school weights', () => {
    expect(computeResultMetrics(55, 70, 40, 60)).toEqual({
      caScore: 40,
      examScore: 60,
      totalScore: 100,
      grade: GradeLetter.A,
    });
  });

  it('validates strictly descending grade thresholds (100 > A > B > C > D > 0)', () => {
    expect(
      validateGradeThresholds({
        gradeAThreshold: 80,
        gradeBThreshold: 70,
        gradeCThreshold: 60,
        gradeDThreshold: 50,
      }),
    ).toBe(true);

    expect(
      validateGradeThresholds({
        gradeAThreshold: 70,
        gradeBThreshold: 75,
        gradeCThreshold: 60,
        gradeDThreshold: 50,
      }),
    ).toBe(false);
  });

  it('derives accurate integer pesewa fee ledgers and statuses', () => {
    expect(deriveFeeLedger(125000, 125000)).toEqual({
      amountPesewas: 125000,
      paidPesewas: 125000,
      balancePesewas: 0,
      status: FeeStatus.PAID,
    });

    expect(deriveFeeLedger(125000, 50000)).toEqual({
      amountPesewas: 125000,
      paidPesewas: 50000,
      balancePesewas: 75000,
      status: FeeStatus.PART_PAID,
    });

    expect(deriveFeeLedger(110000, 0, FeeStatus.OVERDUE)).toEqual({
      amountPesewas: 110000,
      paidPesewas: 0,
      balancePesewas: 110000,
      status: FeeStatus.OVERDUE,
    });

    expect(deriveFeeLedger(110000, 0, FeeStatus.WAIVED).status).toBe(FeeStatus.WAIVED);
  });

  it('validates WCAG white-text contrast >= 4.2:1 for brand colors', () => {
    expect(hasSafeWhiteTextContrast('#3177df')).toBe(true);
    expect(hasSafeWhiteTextContrast('#1e3a8a')).toBe(true);
    expect(hasSafeWhiteTextContrast('#facc15')).toBe(false);
    expect(hasSafeWhiteTextContrast('invalid')).toBe(false);
  });

  it('computes field-level from -> to audit diffs', () => {
    expect(
      diffRecordChanges(
        { schoolName: 'Adom Academy', caWeight: 40 },
        { schoolName: 'Adom International', caWeight: 30 },
        ['schoolName', 'caWeight'],
      ),
    ).toEqual([
      { field: 'schoolName', from: 'Adom Academy', to: 'Adom International' },
      { field: 'caWeight', from: '40', to: '30' },
    ]);
  });

  it('formats ordinal class ranks and Ghanaian report card remarks', () => {
    expect(formatOrdinal(1)).toBe('1st');
    expect(formatOrdinal(2)).toBe('2nd');
    expect(formatOrdinal(3)).toBe('3rd');
    expect(formatOrdinal(4)).toBe('4th');
    expect(formatOrdinal(11)).toBe('11th');
    expect(formatOrdinal(21)).toBe('21st');

    expect(gradeRemark(GradeLetter.A)).toBe('Excellent');
    expect(gradeRemark(GradeLetter.C)).toBe('Good');
    expect(gradeRemark(GradeLetter.E)).toBe('Needs Improvement');
  });
});
