import { useEffect, useRef } from 'react';
import { DEFAULT_SETTINGS } from './data';
import type {
  AcademicSettings,
  GradeLetter,
  GradeThresholds,
  ResultMetrics,
  SchoolSettings,
  StorageReadResult,
  StorageWriteResult,
} from './types';

export function safeNumber(val: unknown, fallback = 0): number {
  if (val === null || val === undefined || val === '' || typeof val === 'boolean') {
    return fallback;
  }
  const num = Number(val);
  return Number.isFinite(num) ? num : fallback;
}

export function parseCurrency(
  val: unknown,
  { allowNegative = false }: { allowNegative?: boolean } = {},
): number {
  if (val === null || val === undefined || val === '' || typeof val === 'boolean') {
    return 0;
  }
  if (typeof val === 'number') {
    if (!Number.isFinite(val)) return 0;
    return allowNegative ? val : Math.max(0, val);
  }
  const cleaned = String(val)
    .replace(/ghs|ghc|gh₵|usd|gbp|eur|[₵$€£,\s]/gi, '')
    .trim();
  if (!cleaned) return 0;
  const num = Number(cleaned);
  if (!Number.isFinite(num)) return 0;
  return allowNegative ? num : Math.max(0, num);
}

export function formatCurrency(val: unknown, currencyCode = 'GHS'): string {
  const num = parseCurrency(val, { allowNegative: true });
  const safeVal = Number.isFinite(num) ? num : 0;
  const code =
    typeof currencyCode === 'string' && currencyCode.trim()
      ? currencyCode.trim().toUpperCase()
      : 'GHS';
  const sign = safeVal < 0 ? '-' : '';
  const formatted = Math.abs(safeVal).toLocaleString('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
  return `${sign}${code} ${formatted}`;
}

export function parsePercent(val: unknown): number {
  if (val === null || val === undefined || val === '' || typeof val === 'boolean') {
    return 0;
  }
  const cleaned =
    typeof val === 'number' ? val : Number(String(val).replace(/[%\s,]/g, '').trim());
  if (!Number.isFinite(cleaned)) return 0;
  return Math.min(100, Math.max(0, cleaned));
}

export function computeRate(num: unknown, den: unknown): number {
  const n = safeNumber(num, 0);
  const d = safeNumber(den, 0);
  if (d <= 0) return 0;
  const ratio = (n / d) * 100;
  if (!Number.isFinite(ratio)) return 0;
  return Math.max(0, Math.round(ratio * 10) / 10);
}

export function computeGrade(total: unknown, thresholds?: Partial<GradeThresholds>): GradeLetter {
  const fallback = DEFAULT_SETTINGS.academic.thresholds;
  const t = thresholds && typeof thresholds === 'object' ? thresholds : fallback;
  const A = safeNumber(t.A, fallback.A);
  const B = safeNumber(t.B, fallback.B);
  const C = safeNumber(t.C, fallback.C);
  const D = safeNumber(t.D, fallback.D);
  const score = safeNumber(total, 0);

  if (score >= A) return 'A';
  if (score >= B) return 'B';
  if (score >= C) return 'C';
  if (score >= D) return 'D';
  return 'E';
}

export function computeResultMetrics(
  record: { ca?: unknown; exam?: unknown } | null | undefined,
  academicSettings?: Partial<AcademicSettings>,
): ResultMetrics {
  const fallback = DEFAULT_SETTINGS.academic;
  const caMax = safeNumber(academicSettings?.caWeight, fallback.caWeight);
  const examMax = safeNumber(academicSettings?.examWeight, fallback.examWeight);
  const thresholds = academicSettings?.thresholds || fallback.thresholds;

  const rawCa = safeNumber(record?.ca, 0);
  const rawExam = safeNumber(record?.exam, 0);
  const ca = Math.min(caMax, Math.max(0, rawCa));
  const exam = Math.min(examMax, Math.max(0, rawExam));
  const total = Math.round((ca + exam) * 10) / 10;
  const grade = computeGrade(total, thresholds);

  return { ca, exam, total, grade };
}

export function getRelativeLuminance(hex: string): number {
  if (typeof hex !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(hex.trim())) return 1;
  const clean = hex.trim().slice(1);
  const channels = [0, 2, 4].map((offset) => {
    const s = parseInt(clean.slice(offset, offset + 2), 16) / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

export function hasSafeWhiteTextContrast(hex: string): boolean {
  if (typeof hex !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(hex.trim())) return false;
  const lum = getRelativeLuminance(hex);
  const ratio = 1.05 / (lum + 0.05);
  return ratio >= 4.2;
}

export function fieldLabel(key: string, settings?: SchoolSettings): string {
  const caWeight = safeNumber(settings?.academic?.caWeight, DEFAULT_SETTINGS.academic.caWeight);
  const examWeight = safeNumber(
    settings?.academic?.examWeight,
    DEFAULT_SETTINGS.academic.examWeight,
  );
  const map: Record<string, string> = {
    id: 'ID',
    name: 'Name',
    class: 'Class',
    guardian: 'Guardian',
    phone: 'Phone',
    attendance: 'Attendance',
    status: 'Status',
    subject: 'Subject',
    date: 'Date',
    ca: `CA / ${caWeight}`,
    exam: `Exam / ${examWeight}`,
    total: 'Total',
    grade: 'Grade',
    term: 'Term',
    amount: 'Amount',
    paid: 'Paid',
    balance: 'Balance',
    method: 'Method',
    audience: 'Audience',
    type: 'Type',
  };
  return map[key] || key;
}

export function safeStorageRead(key: string): StorageReadResult {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return { ok: false, value: null, reason: 'Unavailable' };
    }
    const raw = window.localStorage.getItem(key);
    if (raw === null) {
      return { ok: true, value: null, rawLength: 0 };
    }
    try {
      return { ok: true, value: JSON.parse(raw), rawLength: raw.length };
    } catch {
      return { ok: false, value: null, reason: 'CorruptedJSON', rawLength: raw.length };
    }
  } catch (err) {
    const error = err as { name?: string };
    return { ok: false, value: null, reason: error?.name || 'SecurityError' };
  }
}

export function safeStorageWrite(key: string, value: unknown): StorageWriteResult {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return { ok: false, reason: 'Unavailable' };
    }
    const serialized = JSON.stringify(value);
    window.localStorage.setItem(key, serialized);
    return { ok: true, bytes: serialized.length };
  } catch (err) {
    const error = err as { name?: string; message?: string };
    return {
      ok: false,
      reason: error?.name || 'StorageError',
      message: error?.message || 'Could not persist data to local storage.',
    };
  }
}

export function escapeCsvCell(value: unknown): string {
  const text = String(value ?? '');
  const neutralized = /^\s*[=+\-@]|^[\t\r]/.test(text) ? `'${text}` : text;
  return `"${neutralized.replaceAll('"', '""')}"`;
}

export function exportCsv(
  fields: readonly string[],
  rows: ReadonlyArray<Record<string, unknown>>,
  filenamePrefix = 'edupulse-export',
  headerMap: Record<string, string> = {},
): void {
  const safeFields = Array.isArray(fields) ? fields : [];
  const safeRows = Array.isArray(rows) ? rows : [];
  const headerLine = safeFields.map((f) => escapeCsvCell(headerMap[f] || f)).join(',');
  const dataLines = safeRows.map((row) =>
    safeFields
      .map((f) => escapeCsvCell(row && typeof row === 'object' ? row[f] : ''))
      .join(','),
  );
  const csv = [headerLine, ...dataLines].join('\r\n');
  const blob = new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const dateStamp = new Date().toISOString().slice(0, 10);
  link.href = url;
  link.download = `${filenamePrefix}-${dateStamp}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1000);
}

export function exportJson(data: unknown, filenamePrefix = 'edupulse-backup'): void {
  const serialized = JSON.stringify(data, null, 2);
  const blob = new Blob([serialized], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const dateStamp = new Date().toISOString().slice(0, 10);
  link.href = url;
  link.download = `${filenamePrefix}-${dateStamp}.json`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1000);
}

export function getInitials(name: unknown): string {
  if (typeof name !== 'string') return 'U';
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!parts.length) return 'U';
  return parts
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase();
}

export function generateId(prefix = 'ID'): string {
  const cleanPrefix =
    String(prefix || 'ID')
      .replace(/[^a-zA-Z0-9]/g, '')
      .toUpperCase()
      .slice(0, 8) || 'ID';
  const timePart = Date.now().toString(36).toUpperCase().slice(-5);
  const randPart = Math.random().toString(36).slice(2, 5).toUpperCase();
  return `${cleanPrefix}-${timePart}${randPart}`;
}

export function formatShortDateTime(isoString?: string): string {
  if (!isoString) return '—';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return String(isoString);
  return date.toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

// Reference-counted scroll lock + true LIFO Escape overlay stack with a single window listener
interface OverlayEntry {
  onCloseRef: { current: (() => void) | undefined };
}

const overlayStack: OverlayEntry[] = [];
let savedBodyOverflow = '';

function handleGlobalOverlayKeyDown(event: KeyboardEvent): void {
  if (event.key !== 'Escape' || overlayStack.length === 0) return;
  const top = overlayStack[overlayStack.length - 1];
  if (top && typeof top.onCloseRef.current === 'function') {
    event.preventDefault();
    event.stopPropagation();
    top.onCloseRef.current();
  }
}

export function useOverlayBehavior(isOpen: boolean, onClose?: () => void): void {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!isOpen) return undefined;

    const entry: OverlayEntry = { onCloseRef };
    if (overlayStack.length === 0) {
      if (typeof document !== 'undefined' && document.body) {
        savedBodyOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
      }
      if (typeof window !== 'undefined') {
        window.addEventListener('keydown', handleGlobalOverlayKeyDown);
      }
    }
    overlayStack.push(entry);

    return () => {
      const idx = overlayStack.lastIndexOf(entry);
      if (idx !== -1) overlayStack.splice(idx, 1);

      if (overlayStack.length === 0) {
        if (typeof window !== 'undefined') {
          window.removeEventListener('keydown', handleGlobalOverlayKeyDown);
        }
        if (typeof document !== 'undefined' && document.body) {
          document.body.style.overflow = savedBodyOverflow;
        }
      }
    };
  }, [isOpen]);
}
