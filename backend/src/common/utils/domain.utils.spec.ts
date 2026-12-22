import { FeeStatus, GradeLetter } from '@prisma/client';
import {
  computeGrade,
  computeResultMetrics,
  deriveFeeLedger,
  diffRecordChanges,
  hasSafeWhiteTextContrast,
  validateGradeThresholds,
} from './domain.utils';

describe('domain.utils', () => {
  describe('computeGrade & computeResultMetrics', () => {
    it('computes grades with default thresholds', () => {
      expect(computeGrade(85)).toBe(GradeLetter.A);
      expect(computeGrade(72)).toBe(GradeLetter.B);
      expect(computeGrade(64)).toBe(GradeLetter.C);
      expect(computeGrade(54)).toBe(GradeLetter.D);
      expect(computeGrade(44)).toBe(GradeLetter.E);
    });

    it('clamps CA and Exam scores to configured weights', () => {
      const metrics = computeResultMetrics(50, 75, 40, 60);
      expect(metrics).toEqual({
        caScore: 40,
        examScore: 60,
        totalScore: 100,
        grade: GradeLetter.A,
      });
    });

    it('rejects non-descending grade thresholds', () => {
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
  });

  describe('deriveFeeLedger', () => {
    it('derives PAID, PART_PAID, UNPAID, OVERDUE, and WAIVED statuses in integer pesewas', () => {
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
  });

  describe('hasSafeWhiteTextContrast', () => {
    it('accepts accessible brand colors and rejects pale colors', () => {
      expect(hasSafeWhiteTextContrast('#3177df')).toBe(true);
      expect(hasSafeWhiteTextContrast('#1e3a8a')).toBe(true);
      expect(hasSafeWhiteTextContrast('#facc15')).toBe(false);
      expect(hasSafeWhiteTextContrast('not-a-hex')).toBe(false);
    });
  });

  describe('diffRecordChanges', () => {
    it('records field-level from -> to changes', () => {
      const diffs = diffRecordChanges(
        { schoolName: 'Adom Academy', caWeight: 40 },
        { schoolName: 'Adom International', caWeight: 30 },
        ['schoolName', 'caWeight'],
      );
      expect(diffs).toEqual([
        { field: 'schoolName', from: 'Adom Academy', to: 'Adom International' },
        { field: 'caWeight', from: '40', to: '30' },
      ]);
    });
  });
});
