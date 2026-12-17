import { describe, expect, it } from 'vitest';
import {
  computeGrade,
  computeRate,
  computeResultMetrics,
  escapeCsvCell,
  formatCurrency,
  getInitials,
  getRelativeLuminance,
  hasSafeWhiteTextContrast,
  parseCurrency,
  parsePercent,
  safeNumber,
} from '../../src/utils';

describe('safeNumber', () => {
  it('returns finite numbers and falls back on null/undefined/empty/booleans/NaN/Infinity', () => {
    expect(safeNumber(42)).toBe(42);
    expect(safeNumber('36.5')).toBe(36.5);
    expect(safeNumber(0, 99)).toBe(0);
    expect(safeNumber(null, 5)).toBe(5);
    expect(safeNumber(undefined, 5)).toBe(5);
    expect(safeNumber('', 5)).toBe(5);
    expect(safeNumber(true, 5)).toBe(5);
    expect(safeNumber(false, 5)).toBe(5);
    expect(safeNumber(NaN, 7)).toBe(7);
    expect(safeNumber(Infinity, 7)).toBe(7);
    expect(safeNumber(-Infinity, 7)).toBe(7);
    expect(safeNumber('not-a-number', 7)).toBe(7);
  });
});

describe('parseCurrency & formatCurrency', () => {
  it('parses formatted Ghanaian cedi and international currency strings', () => {
    expect(parseCurrency('GHS 1,250')).toBe(1250);
    expect(parseCurrency('GH₵ 99.50')).toBe(99.5);
    expect(parseCurrency('GHC 2,400.75')).toBe(2400.75);
    expect(parseCurrency('$500.25')).toBe(500.25);
    expect(parseCurrency(1350)).toBe(1350);
  });

  it('clamps negatives to 0 by default and preserves them with allowNegative', () => {
    expect(parseCurrency('GHS -999')).toBe(0);
    expect(parseCurrency(-250)).toBe(0);
    expect(parseCurrency('GHS -999', { allowNegative: true })).toBe(-999);
    expect(parseCurrency(-250.5, { allowNegative: true })).toBe(-250.5);
  });

  it('returns 0 for NaN, Infinity, garbage strings, null, and booleans', () => {
    expect(parseCurrency('GHS NaN')).toBe(0);
    expect(parseCurrency('garbage')).toBe(0);
    expect(parseCurrency(Infinity)).toBe(0);
    expect(parseCurrency(-Infinity)).toBe(0);
    expect(parseCurrency(NaN)).toBe(0);
    expect(parseCurrency(null)).toBe(0);
    expect(parseCurrency(undefined)).toBe(0);
    expect(parseCurrency(true)).toBe(0);
    expect(parseCurrency('')).toBe(0);
  });

  it('formats currency values cleanly with currency code and sign handling', () => {
    expect(formatCurrency(1250)).toBe('GHS 1,250');
    expect(formatCurrency('GH₵ 99.50', 'GHS')).toBe('GHS 99.5');
    expect(formatCurrency(1250.556, 'USD')).toBe('USD 1,250.56');
    expect(formatCurrency(-450, 'GHS')).toBe('-GHS 450');
    expect(formatCurrency('GHS NaN', 'GHS')).toBe('GHS 0');
    expect(formatCurrency(Infinity, 'eur')).toBe('EUR 0');
    expect(formatCurrency('garbage', '')).toBe('GHS 0');
  });
});

describe('parsePercent & computeRate', () => {
  it('parses percentages and clamps strictly to 0–100', () => {
    expect(parsePercent('96%')).toBe(96);
    expect(parsePercent(' 88.5 % ')).toBe(88.5);
    expect(parsePercent(140)).toBe(100);
    expect(parsePercent(-12)).toBe(0);
    expect(parsePercent('NaN%')).toBe(0);
    expect(parsePercent('garbage')).toBe(0);
    expect(parsePercent(null)).toBe(0);
    expect(parsePercent(true)).toBe(0);
  });

  it('computes rounded percentage rates and guards zero/negative denominators and NaN', () => {
    expect(computeRate(4, 6)).toBe(66.7);
    expect(computeRate(5, 5)).toBe(100);
    expect(computeRate(0, 10)).toBe(0);
    expect(computeRate(10, 0)).toBe(0);
    expect(computeRate(10, -5)).toBe(0);
    expect(computeRate('NaN', 10)).toBe(0);
    expect(computeRate(10, 'NaN')).toBe(0);
    expect(computeRate(-5, 10)).toBe(0);
  });
});

describe('computeGrade & computeResultMetrics', () => {
  it('computes grades against default and custom thresholds', () => {
    expect(computeGrade(85)).toBe('A');
    expect(computeGrade(75)).toBe('B');
    expect(computeGrade(65)).toBe('C');
    expect(computeGrade(50)).toBe('D');
    expect(computeGrade(49.9)).toBe('E');
    expect(computeGrade('NaN')).toBe('E');

    const custom = { A: 75, B: 65, C: 55, D: 45 };
    expect(computeGrade(78, custom)).toBe('A');
    expect(computeGrade(66, custom)).toBe('B');
    expect(computeGrade(55, custom)).toBe('C');
    expect(computeGrade(45, custom)).toBe('D');
    expect(computeGrade(44, custom)).toBe('E');
  });

  it('clamps CA/Exam to configured weights and calculates total & grade', () => {
    const metrics = computeResultMetrics(
      { ca: 50, exam: 80 },
      { caWeight: 30, examWeight: 70, thresholds: { A: 85, B: 75, C: 65, D: 50 } },
    );
    expect(metrics).toEqual({ ca: 30, exam: 70, total: 100, grade: 'A' });

    const negMetrics = computeResultMetrics({ ca: -10, exam: 'abc' });
    expect(negMetrics).toEqual({ ca: 0, exam: 0, total: 0, grade: 'E' });

    const normal = computeResultMetrics(
      { ca: 32, exam: 46 },
      { caWeight: 40, examWeight: 60, thresholds: { A: 75, B: 65, C: 55, D: 45 } },
    );
    expect(normal).toEqual({ ca: 32, exam: 46, total: 78, grade: 'A' });
  });
});

describe('escapeCsvCell (formula injection neutralization)', () => {
  it('neutralizes spreadsheet formula prefixes including leading whitespace, tabs, and CR', () => {
    expect(escapeCsvCell('=CMD()')).toBe(`"'=CMD()"`);
    expect(escapeCsvCell('+1+1')).toBe(`"'+1+1"`);
    expect(escapeCsvCell('-2+3')).toBe(`"'-2+3"`);
    expect(escapeCsvCell('@SUM(1)')).toBe(`"'@SUM(1)"`);
    expect(escapeCsvCell('\t=1')).toBe(`"'\t=1"`);
    expect(escapeCsvCell('\r+1')).toBe(`"'\r+1"`);
    expect(escapeCsvCell('  =1')).toBe(`"'  =1"`);
    expect(escapeCsvCell(`=CMD|' /C calc'!A0`)).toBe(`"'=CMD|' /C calc'!A0"`);
  });

  it('escapes double quotes properly and leaves benign strings unprefixed', () => {
    expect(escapeCsvCell('Ama "Ace" Mensah')).toBe(`"Ama ""Ace"" Mensah"`);
    expect(escapeCsvCell('=SUM("A1:A2")')).toBe(`"'=SUM(""A1:A2"")"`);
    expect(escapeCsvCell('Adom Academy')).toBe(`"Adom Academy"`);
    expect(escapeCsvCell(null)).toBe(`""`);
    expect(escapeCsvCell(undefined)).toBe(`""`);
  });
});

describe('getInitials & color contrast helpers', () => {
  it('extracts up to 2 uppercase initials safely', () => {
    expect(getInitials('Dr. Ama Ofori')).toBe('DA');
    expect(getInitials('Adom Academy')).toBe('AA');
    expect(getInitials('Kofi')).toBe('K');
    expect(getInitials('   ')).toBe('U');
    expect(getInitials(null)).toBe('U');
    expect(getInitials(42)).toBe('U');
  });

  it('evaluates WCAG white-text contrast accurately', () => {
    expect(getRelativeLuminance('#000000')).toBeCloseTo(0, 5);
    expect(getRelativeLuminance('#ffffff')).toBeCloseTo(1, 5);
    expect(getRelativeLuminance('not-hex')).toBe(1);

    expect(hasSafeWhiteTextContrast('#3177df')).toBe(true);
    expect(hasSafeWhiteTextContrast('#0f766e')).toBe(true);
    expect(hasSafeWhiteTextContrast('#1e3a8a')).toBe(true);
    expect(hasSafeWhiteTextContrast('#ffffff')).toBe(false);
    expect(hasSafeWhiteTextContrast('#facc15')).toBe(false);
    expect(hasSafeWhiteTextContrast('#e5e7eb')).toBe(false);
    expect(hasSafeWhiteTextContrast('invalid')).toBe(false);
  });
});
