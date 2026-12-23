import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  dispatchSchoolNotifications,
  getStoredSession,
  resolveMediaUrl,
  uploadMediaFile,
  type NotificationDispatchType,
} from '../apiClient';
import {
  ALLOWED_PAGE_SIZES,
  BRAND_SWATCHES,
  CURRENCY_CODES,
  DEFAULT_SETTINGS,
  MAX_SETTINGS_AUDIT,
  MOMO_PROVIDERS,
  PAYMENT_CHANNELS,
} from '../data';
import {
  DB_QUERY_KEY,
  useResetDemoMutation,
  useSaveSettingsMutation,
  type StorageErrorHandler,
} from '../queries';
import {
  computeGrade,
  exportJson,
  formatShortDateTime,
  generateId,
  hasSafeWhiteTextContrast,
  safeNumber,
} from '../utils';
import { Badge, ConfirmModal, EmptyState } from './UiPrimitives';
import type {
  CurrencyCode,
  EduPulseDb,
  GradeThresholds,
  MomoProvider,
  PageSizeOption,
  PaymentChannel,
  Role,
  SchoolSettings,
  SettingsAuditEntry,
  SettingsDiffItem,
  SettingsTabId,
  ToastTone,
} from '../types';

const SETTINGS_TABS: readonly { id: SettingsTabId; label: string }[] = [
  { id: 'profile', label: 'School Profile' },
  { id: 'academic', label: 'Academic & Grading' },
  { id: 'finance', label: 'Finance & Billing' },
  { id: 'controls', label: 'Notifications & Controls' },
  { id: 'data', label: 'Data & Audit' },
];

const FIELD_LABELS: Record<string, string> = {
  'profile.schoolName': 'School Name',
  'profile.location': 'Location',
  'profile.institutionCode': 'Institution Code',
  'profile.motto': 'School Motto',
  'profile.contactEmail': 'Contact Email',
  'profile.contactPhone': 'Contact Phone',
  'profile.headmasterName': 'Headmaster Name',
  'profile.bursarName': 'Bursar Name',
  'profile.brandColor': 'Brand Accent Color',
  'academic.academicYear': 'Academic Year',
  'academic.currentTerm': 'Current Term',
  'academic.termStartDate': 'Term Start Date',
  'academic.termEndDate': 'Term End Date',
  'academic.caWeight': 'CA Weight (%)',
  'academic.examWeight': 'Exam Weight (%)',
  'academic.thresholds.A': 'Grade A Threshold',
  'academic.thresholds.B': 'Grade B Threshold',
  'academic.thresholds.C': 'Grade C Threshold',
  'academic.thresholds.D': 'Grade D Threshold',
  'finance.currencyCode': 'Currency Code',
  'finance.defaultTermFee': 'Default Term Fee',
  'finance.paymentGraceDays': 'Payment Grace Days',
  'finance.allowPartPayment': 'Allow Part Payment',
  'finance.acceptedChannels': 'Accepted Channels',
  'finance.momoProvider': 'MoMo Provider',
  'finance.momoMerchantId': 'MoMo Merchant ID',
  'finance.invoicePrefix': 'Invoice Prefix',
  'finance.receiptPrefix': 'Receipt Prefix',
  'finance.lateFeePenaltyPercent': 'Late Fee Penalty (%)',
  'controls.compactMode': 'Compact Mode',
  'controls.rowsPerPageDefault': 'Default Rows / Page',
  'controls.enableCsvExport': 'Enable CSV Export',
  'controls.portalNotice': 'Portal Notice',
  'controls.smsFeeReminders': 'SMS Fee Reminders',
  'controls.smsAttendanceAlerts': 'SMS Attendance Alerts',
  'controls.emailWeeklyDigest': 'Email Weekly Digest',
  'controls.portalMaintenanceLock': 'Maintenance Lock',
};

type NumericInput = number | '';

interface SettingsDraft {
  profile: SchoolSettings['profile'];
  academic: Omit<SchoolSettings['academic'], 'caWeight' | 'examWeight' | 'thresholds'> & {
    caWeight: NumericInput;
    examWeight: NumericInput;
    thresholds: Record<keyof GradeThresholds, NumericInput>;
  };
  finance: Omit<
    SchoolSettings['finance'],
    'defaultTermFee' | 'paymentGraceDays' | 'lateFeePenaltyPercent'
  > & {
    defaultTermFee: NumericInput;
    paymentGraceDays: NumericInput;
    lateFeePenaltyPercent: NumericInput;
  };
  controls: SchoolSettings['controls'];
}

function cloneSettings(s?: SchoolSettings): SettingsDraft {
  return JSON.parse(JSON.stringify(s || DEFAULT_SETTINGS)) as SettingsDraft;
}

export function validateSettings(draft: SettingsDraft): Record<string, string> {
  const errors: Record<string, string> = {};
  const p = draft.profile;
  const a = draft.academic;
  const f = draft.finance;
  const c = draft.controls;

  const schoolName = String(p.schoolName || '').trim();
  if (schoolName.length < 2 || schoolName.length > 80) {
    errors['profile.schoolName'] = 'School name must be 2–80 characters.';
  }
  const location = String(p.location || '').trim();
  if (location.length < 2 || location.length > 80) {
    errors['profile.location'] = 'Location must be 2–80 characters.';
  }
  const code = String(p.institutionCode || '').trim();
  if (!/^[a-z0-9][a-z0-9.-]{2,58}$/i.test(code)) {
    errors['profile.institutionCode'] = 'Enter a valid code (e.g. adom.edupulse.gh).';
  }
  if (String(p.motto || '').length > 120) {
    errors['profile.motto'] = 'Motto cannot exceed 120 characters.';
  }
  const email = String(p.contactEmail || '').trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    errors['profile.contactEmail'] = 'Enter a valid email address.';
  }
  const phone = String(p.contactPhone || '').trim();
  if (phone.length < 7 || phone.length > 25) {
    errors['profile.contactPhone'] = 'Enter a valid phone number (7–25 characters).';
  }
  const headmaster = String(p.headmasterName || '').trim();
  if (headmaster.length < 2 || headmaster.length > 80) {
    errors['profile.headmasterName'] = 'Headmaster name must be 2–80 characters.';
  }
  const bursar = String(p.bursarName || '').trim();
  if (bursar.length < 2 || bursar.length > 80) {
    errors['profile.bursarName'] = 'Bursar name must be 2–80 characters.';
  }
  const brandHex = String(p.brandColor || '').trim();
  if (!/^#[0-9a-fA-F]{6}$/.test(brandHex)) {
    errors['profile.brandColor'] = 'Select a valid 6-digit hex color.';
  } else if (!hasSafeWhiteTextContrast(brandHex)) {
    errors['profile.brandColor'] =
      'Choose a darker brand color so white button text stays legible (contrast >= 4.2:1).';
  }

  // Academic
  const year = String(a.academicYear || '').trim();
  if (year.length < 4 || year.length > 20) {
    errors['academic.academicYear'] = 'Academic year must be 4–20 characters (e.g. 2026/27).';
  }
  const startDate = String(a.termStartDate || '').trim();
  const endDate = String(a.termEndDate || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate)) {
    errors['academic.termStartDate'] = 'Enter a valid start date (YYYY-MM-DD).';
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(endDate)) {
    errors['academic.termEndDate'] = 'Enter a valid end date (YYYY-MM-DD).';
  } else if (/^\d{4}-\d{2}-\d{2}$/.test(startDate) && endDate < startDate) {
    errors['academic.termEndDate'] = 'Term end date must be on or after the start date.';
  }

  const ca = safeNumber(a.caWeight, NaN);
  const ex = safeNumber(a.examWeight, NaN);
  if (Number.isNaN(ca) || ca < 0 || ca > 100) {
    errors['academic.caWeight'] = 'CA weight must be between 0 and 100.';
  }
  if (Number.isNaN(ex) || ex < 0 || ex > 100) {
    errors['academic.examWeight'] = 'Exam weight must be between 0 and 100.';
  }
  const roundedWeightSum =
    !Number.isNaN(ca) && !Number.isNaN(ex) ? Math.round((ca + ex) * 100) / 100 : NaN;
  if (!Number.isNaN(roundedWeightSum) && roundedWeightSum !== 100) {
    errors['academic.weightsSum'] =
      `CA (${ca}%) + Exam (${ex}%) must equal 100%. Currently ${roundedWeightSum}%.`;
  }

  const t = a.thresholds;
  const tA = safeNumber(t.A, NaN);
  const tB = safeNumber(t.B, NaN);
  const tC = safeNumber(t.C, NaN);
  const tD = safeNumber(t.D, NaN);
  if ([tA, tB, tC, tD].some((v) => Number.isNaN(v))) {
    errors['academic.thresholds'] = 'All grade thresholds (A, B, C, D) must be valid numbers.';
  } else if (!(100 > tA && tA > tB && tB > tC && tC > tD && tD > 0)) {
    errors['academic.thresholds'] = 'Thresholds must satisfy 100 > A > B > C > D > 0.';
  }

  // Finance
  if (!CURRENCY_CODES.includes(String(f.currencyCode || '').trim().toUpperCase() as CurrencyCode)) {
    errors['finance.currencyCode'] = 'Choose a supported currency code.';
  }
  const fee = safeNumber(f.defaultTermFee, NaN);
  if (Number.isNaN(fee) || fee < 0 || fee > 10000000) {
    errors['finance.defaultTermFee'] = 'Default term fee must be between 0 and 10,000,000.';
  }
  const grace = safeNumber(f.paymentGraceDays, NaN);
  if (Number.isNaN(grace) || grace < 0 || grace > 180 || !Number.isInteger(grace)) {
    errors['finance.paymentGraceDays'] = 'Payment grace days must be a whole number from 0 to 180.';
  }
  const channels = Array.isArray(f.acceptedChannels)
    ? f.acceptedChannels.filter((ch) => PAYMENT_CHANNELS.includes(ch))
    : [];
  if (channels.length === 0) {
    errors['finance.acceptedChannels'] = 'Select at least one accepted payment channel.';
  }
  if (!MOMO_PROVIDERS.includes(String(f.momoProvider || '').trim() as MomoProvider)) {
    errors['finance.momoProvider'] = 'Select a supported Mobile Money provider.';
  }
  const merchantId = String(f.momoMerchantId || '').trim();
  if (merchantId.length > 40) {
    errors['finance.momoMerchantId'] = 'Merchant ID cannot exceed 40 characters.';
  } else if (channels.includes('Mobile Money') && !merchantId) {
    errors['finance.momoMerchantId'] = 'Merchant ID is required when Mobile Money is enabled.';
  }
  const invPrefix = String(f.invoicePrefix || '').trim();
  if (!/^[A-Z0-9]{2,8}$/.test(invPrefix)) {
    errors['finance.invoicePrefix'] = 'Use 2–8 uppercase letters or digits (e.g. INV).';
  }
  const recPrefix = String(f.receiptPrefix || '').trim();
  if (!/^[A-Z0-9]{2,8}$/.test(recPrefix)) {
    errors['finance.receiptPrefix'] = 'Use 2–8 uppercase letters or digits (e.g. TXN).';
  }
  const penalty = safeNumber(f.lateFeePenaltyPercent, NaN);
  if (Number.isNaN(penalty) || penalty < 0 || penalty > 50) {
    errors['finance.lateFeePenaltyPercent'] = 'Late fee penalty must be between 0% and 50%.';
  }

  // Controls
  if (String(c.portalNotice || '').length > 160) {
    errors['controls.portalNotice'] = 'Portal notice cannot exceed 160 characters.';
  }
  if (!ALLOWED_PAGE_SIZES.includes(Number(c.rowsPerPageDefault) as PageSizeOption)) {
    errors['controls.rowsPerPageDefault'] = 'Choose 10, 25, 50, or 100 rows per page.';
  }

  return errors;
}

function flattenForDiff(
  obj: Record<string, unknown>,
  prefix = '',
  out: Record<string, unknown> = {},
): Record<string, unknown> {
  for (const [key, val] of Object.entries(obj || {})) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (Array.isArray(val)) {
      out[path] = val.join(', ');
    } else if (val && typeof val === 'object') {
      flattenForDiff(val as Record<string, unknown>, path, out);
    } else {
      out[path] = val;
    }
  }
  return out;
}

function formatDiffVal(val: unknown): string {
  if (typeof val === 'boolean') return val ? 'Enabled' : 'Disabled';
  if (val === '' || val === null || val === undefined) return 'Empty';
  const s = String(val);
  return s.length > 60 ? `${s.slice(0, 57)}...` : s;
}

function computeDiffs(prevSettings: SchoolSettings, nextSettings: SchoolSettings): SettingsDiffItem[] {
  const before = flattenForDiff(prevSettings as unknown as Record<string, unknown>);
  const after = flattenForDiff(nextSettings as unknown as Record<string, unknown>);
  const keys = new Set([...Object.keys(before), ...Object.keys(after)]);
  const changes: SettingsDiffItem[] = [];
  for (const key of keys) {
    if (key === 'academic.terms') continue;
    if (before[key] !== after[key]) {
      changes.push({
        field: FIELD_LABELS[key] || key,
        from: formatDiffVal(before[key]),
        to: formatDiffVal(after[key]),
      });
    }
  }
  return changes;
}

export interface SettingsPageProps {
  role: Role;
  db: EduPulseDb;
  settings?: SchoolSettings;
  showToast?: (message: string, tone?: ToastTone) => void;
  onStorageError?: StorageErrorHandler;
  onDirtyChange?: (isDirty: boolean) => void;
  onBackToOverview: () => void;
}

export default function SettingsPage({
  role,
  db,
  settings,
  showToast,
  onStorageError,
  onDirtyChange,
  onBackToOverview,
}: SettingsPageProps) {
  const { saveSettings } = useSaveSettingsMutation(onStorageError);
  const { resetDemo } = useResetDemoMutation(onStorageError);
  const queryClient = useQueryClient();
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [dispatchingType, setDispatchingType] = useState<NotificationDispatchType | null>(null);

  const [activeTab, setActiveTab] = useState<SettingsTabId>('profile');
  const [draft, setDraft] = useState<SettingsDraft>(() => cloneSettings(settings));
  const [showErrors, setShowErrors] = useState(false);
  const [saving, setSaving] = useState(false);
  const [resetModalOpen, setResetModalOpen] = useState(false);
  const saveLockRef = useRef(false);
  const saveTimerRef = useRef<number | null>(null);

  const committedSettings = settings || DEFAULT_SETTINGS;
  const committedJson = useMemo(() => JSON.stringify(committedSettings), [committedSettings]);
  const draftJson = useMemo(() => JSON.stringify(draft), [draft]);
  const isDirty = committedJson !== draftJson;

  useEffect(() => {
    setDraft(cloneSettings(committedSettings));
    setShowErrors(false);
  }, [committedJson]);

  useEffect(() => {
    if (onDirtyChange) onDirtyChange(role === 'Headmaster' && isDirty);
  }, [isDirty, role, onDirtyChange]);

  useEffect(() => {
    return () => {
      if (saveTimerRef.current !== null) window.clearTimeout(saveTimerRef.current);
      if (onDirtyChange) onDirtyChange(false);
    };
  }, [onDirtyChange]);

  const errors = useMemo(() => validateSettings(draft), [draft]);

  const tabErrorCounts = useMemo<Record<SettingsTabId, number>>(() => {
    const counts: Record<SettingsTabId, number> = {
      profile: 0,
      academic: 0,
      finance: 0,
      controls: 0,
      data: 0,
    };
    for (const key of Object.keys(errors)) {
      const section = key.split('.')[0] as SettingsTabId;
      if (section in counts) counts[section] += 1;
    }
    return counts;
  }, [errors]);

  const totalErrors = Object.keys(errors).length;

  const storageStats = useMemo(() => {
    let bytes = 0;
    try {
      bytes = new Blob([JSON.stringify(db)]).size;
    } catch {
      bytes = JSON.stringify(db || {}).length;
    }
    const quotaBytes = 5 * 1024 * 1024;
    const percent = Math.min(100, Math.round((bytes / quotaBytes) * 1000) / 10);
    const displaySize =
      bytes >= 1024 * 1024
        ? `${(bytes / (1024 * 1024)).toFixed(2)} MB`
        : `${(bytes / 1024).toFixed(1)} KB`;

    const tone: 'green' | 'amber' | 'red' = percent >= 90 ? 'red' : percent >= 70 ? 'amber' : 'green';
    const statusLabel =
      percent >= 90 ? 'Critical (>=90%)' : percent >= 70 ? 'Elevated (>=70%)' : 'Healthy';

    const collections: Array<[string, number]> = [
      ['Students', db?.students?.length || 0],
      ['Teachers', db?.teachers?.length || 0],
      ['Attendance', db?.attendance?.length || 0],
      ['Results', db?.results?.length || 0],
      ['Fee Invoices', db?.fees?.length || 0],
      ['Payments', db?.payments?.length || 0],
      ['Announcements', db?.announcements?.length || 0],
      ['Calendar Events', db?.calendar?.length || 0],
      ['Report Snapshots', db?.reportSnapshots?.length || 0],
      ['Audit Entries', db?.settingsAudit?.length || 0],
    ];

    return { bytes, displaySize, percent, tone, statusLabel, collections };
  }, [db]);

  if (role !== 'Headmaster') {
    return (
      <section className="card access-denied-card">
        <div className="eyebrow">Administrator access required</div>
        <h2>School Settings are restricted to the Headmaster</h2>
        <p className="muted-copy">
          Only the <strong>Headmaster</strong> can modify school profile details, grading weights,
          billing configuration, portal notices, and backup controls. Your current role is{' '}
          <strong>{role}</strong>.
        </p>
        <div className="head-actions">
          <button type="button" className="btn primary" onClick={onBackToOverview}>
            ← Back to Overview
          </button>
        </div>
      </section>
    );
  }

  const updateProfile = <K extends keyof SettingsDraft['profile']>(
    field: K,
    value: SettingsDraft['profile'][K],
  ) => {
    setDraft((prev) => ({ ...prev, profile: { ...prev.profile, [field]: value } }));
  };

  const updateAcademic = <K extends keyof SettingsDraft['academic']>(
    field: K,
    value: SettingsDraft['academic'][K],
  ) => {
    setDraft((prev) => ({ ...prev, academic: { ...prev.academic, [field]: value } }));
  };

  const updateFinance = <K extends keyof SettingsDraft['finance']>(
    field: K,
    value: SettingsDraft['finance'][K],
  ) => {
    setDraft((prev) => ({ ...prev, finance: { ...prev.finance, [field]: value } }));
  };

  const updateControls = <K extends keyof SettingsDraft['controls']>(
    field: K,
    value: SettingsDraft['controls'][K],
  ) => {
    setDraft((prev) => ({ ...prev, controls: { ...prev.controls, [field]: value } }));
  };

  const updateThreshold = (gradeKey: keyof GradeThresholds, rawVal: string) => {
    const val: NumericInput = rawVal === '' ? '' : Number(rawVal);
    setDraft((prev) => ({
      ...prev,
      academic: {
        ...prev.academic,
        thresholds: {
          ...prev.academic.thresholds,
          [gradeKey]: val,
        },
      },
    }));
  };

  const toggleChannel = (channel: PaymentChannel) => {
    setDraft((prev) => {
      const current = Array.isArray(prev.finance.acceptedChannels)
        ? prev.finance.acceptedChannels
        : [];
      const nextSet = new Set<PaymentChannel>(current);
      if (nextSet.has(channel)) {
        nextSet.delete(channel);
      } else {
        nextSet.add(channel);
      }
      const next = PAYMENT_CHANNELS.filter((c) => nextSet.has(c));
      return {
        ...prev,
        finance: {
          ...prev.finance,
          acceptedChannels: next,
        },
      };
    });
  };

  const handleDiscard = () => {
    setDraft(cloneSettings(committedSettings));
    setShowErrors(false);
    if (showToast) showToast('Discarded unsaved settings changes.', 'default');
  };

  const handleSave = () => {
    if (saveLockRef.current) return;
    setShowErrors(true);

    const validation = validateSettings(draft);
    const errorKeys = Object.keys(validation);
    if (errorKeys.length > 0) {
      const firstSection = errorKeys[0].split('.')[0] as SettingsTabId;
      if (SETTINGS_TABS.some((t) => t.id === firstSection)) {
        setActiveTab(firstSection);
      }
      if (showToast) {
        showToast(
          `Please fix ${errorKeys.length} validation ${errorKeys.length === 1 ? 'issue' : 'issues'} before saving.`,
          'error',
        );
      }
      return;
    }

    saveLockRef.current = true;
    setSaving(true);

    const normalized: SchoolSettings = {
      profile: {
        ...draft.profile,
        schoolName: String(draft.profile.schoolName).trim(),
        location: String(draft.profile.location).trim(),
        institutionCode: String(draft.profile.institutionCode).trim(),
        motto: String(draft.profile.motto || '').trim(),
        contactEmail: String(draft.profile.contactEmail).trim(),
        contactPhone: String(draft.profile.contactPhone).trim(),
        headmasterName: String(draft.profile.headmasterName).trim(),
        bursarName: String(draft.profile.bursarName).trim(),
        brandColor: String(draft.profile.brandColor).trim(),
      },
      academic: {
        ...draft.academic,
        academicYear: String(draft.academic.academicYear).trim(),
        caWeight: Number(draft.academic.caWeight),
        examWeight: Number(draft.academic.examWeight),
        thresholds: {
          A: Number(draft.academic.thresholds.A),
          B: Number(draft.academic.thresholds.B),
          C: Number(draft.academic.thresholds.C),
          D: Number(draft.academic.thresholds.D),
        },
      },
      finance: {
        ...draft.finance,
        defaultTermFee: Number(draft.finance.defaultTermFee),
        paymentGraceDays: Number(draft.finance.paymentGraceDays),
        lateFeePenaltyPercent: Number(draft.finance.lateFeePenaltyPercent),
        invoicePrefix: String(draft.finance.invoicePrefix).trim().toUpperCase(),
        receiptPrefix: String(draft.finance.receiptPrefix).trim().toUpperCase(),
        momoMerchantId: String(draft.finance.momoMerchantId || '').trim(),
      },
      controls: {
        ...draft.controls,
        rowsPerPageDefault: Number(draft.controls.rowsPerPageDefault) as PageSizeOption,
        portalNotice: String(draft.controls.portalNotice || '').slice(0, 160),
      },
    };

    const changes = computeDiffs(committedSettings, normalized);
    const currentResults = Array.isArray(db?.results) ? db.results : [];
    let regradedCount = 0;
    for (const row of currentResults) {
      const total = safeNumber(row?.total, safeNumber(row?.ca, 0) + safeNumber(row?.exam, 0));
      const nextGrade = computeGrade(total, normalized.academic.thresholds);
      if (nextGrade !== row?.grade) regradedCount += 1;
    }

    const auditEntry: SettingsAuditEntry = {
      id: generateId('AUD'),
      timestamp: new Date().toISOString(),
      actor: normalized.profile.headmasterName || 'Headmaster',
      role: 'Headmaster',
      summary:
        changes.length > 0
          ? `Updated ${changes.length} setting${changes.length === 1 ? '' : 's'}${regradedCount > 0 ? ` · Re-graded ${regradedCount} results` : ''}`
          : 'Saved school settings',
      changes,
    };

    saveSettings({ settings: normalized, auditEntry });
    setShowErrors(false);

    if (showToast) {
      showToast(
        regradedCount > 0
          ? `Settings saved & ${regradedCount} result grades recalculated.`
          : 'School settings saved successfully.',
        'success',
      );
    }

    if (saveTimerRef.current !== null) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(() => {
      saveLockRef.current = false;
      setSaving(false);
      saveTimerRef.current = null;
    }, 350);
  };

  const handleExportBackup = () => {
    exportJson(db, 'edupulse-full-backup');
    if (showToast) showToast('Downloaded full JSON backup.', 'success');
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!getStoredSession()) {
      if (showToast) showToast('Sign in to the live backend API to upload a school logo.', 'warning');
      return;
    }
    setUploadingLogo(true);
    try {
      const uploaded = await uploadMediaFile({ file, category: 'SCHOOL_LOGO' });
      setDraft((prev) => ({
        ...prev,
        profile: { ...prev.profile, logoUrl: uploaded.url },
      }));
      await queryClient.invalidateQueries({ queryKey: DB_QUERY_KEY });
      if (showToast) showToast('School logo uploaded and applied across the portal.', 'success');
    } catch (err) {
      if (showToast) {
        showToast(err instanceof Error ? err.message : 'Unable to upload school logo.', 'error');
      }
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleDispatchNotification = async (type: NotificationDispatchType) => {
    if (!getStoredSession()) {
      if (showToast) showToast('Sign in to the live backend API to send notifications.', 'warning');
      return;
    }
    setDispatchingType(type);
    try {
      const res = await dispatchSchoolNotifications({ type });
      await queryClient.invalidateQueries({ queryKey: DB_QUERY_KEY });
      if (showToast) showToast(res.summary, 'success');
    } catch (err) {
      if (showToast) {
        showToast(err instanceof Error ? err.message : 'Unable to dispatch notification.', 'error');
      }
    } finally {
      setDispatchingType(null);
    }
  };

  const handleConfirmReset = () => {
    resetDemo();
    setDraft(cloneSettings(DEFAULT_SETTINGS));
    setShowErrors(false);
    setResetModalOpen(false);
    if (onDirtyChange) onDirtyChange(false);
    if (showToast) showToast('Demo data and school settings restored to defaults.', 'success');
  };

  const getError = (key: string) => (showErrors || isDirty ? errors[key] : undefined);
  const weightSum =
    Math.round(
      (safeNumber(draft.academic.caWeight, 0) + safeNumber(draft.academic.examWeight, 0)) * 100,
    ) / 100;
  const auditEntries = Array.isArray(db?.settingsAudit) ? db.settingsAudit : [];

  return (
    <div className="settings-page">
      <div className="page-head">
        <div>
          <div className="eyebrow">
            {committedSettings.profile.schoolName || 'Adom Academy'} · Administration
          </div>
          <h1>School Settings</h1>
          <p>
            Configure school identity, academic grading policy, billing rules, portal controls, and
            audit logs.
          </p>
        </div>
      </div>

      <div className={`settings-savebar ${isDirty ? 'is-dirty' : ''}`}>
        <div className="savebar-status">
          <Badge
            value={isDirty ? 'Unsaved changes' : 'All changes saved'}
            tone={isDirty ? 'amber' : 'green'}
          />
          {totalErrors > 0 && (showErrors || isDirty) && (
            <Badge
              value={`${totalErrors} validation ${totalErrors === 1 ? 'error' : 'errors'}`}
              tone="red"
            />
          )}
        </div>
        <div className="savebar-actions">
          <button
            type="button"
            className="btn"
            disabled={!isDirty || saving}
            onClick={handleDiscard}
          >
            Discard
          </button>
          <button
            type="button"
            className="btn primary"
            disabled={!isDirty || saving}
            onClick={handleSave}
          >
            {saving ? 'Saving...' : 'Save settings'}
          </button>
        </div>
      </div>

      <div className="tab-strip" role="tablist" aria-label="Settings sections">
        {SETTINGS_TABS.map((tab) => {
          const errCount = showErrors || isDirty ? tabErrorCounts[tab.id] : 0;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              className={`tab-pill ${activeTab === tab.id ? 'active' : ''}`}
              onClick={() => setActiveTab(tab.id)}
            >
              <span>{tab.label}</span>
              {errCount > 0 && (
                <span className="tab-error-badge" aria-label={`${errCount} errors`}>
                  {errCount}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {activeTab === 'profile' && (
        <section className="card">
          <div className="card-head">
            <div>
              <h2>School Profile & Branding</h2>
              <p>Identity displayed across the portal shell, login screen, and printable reports.</p>
            </div>
          </div>

          <div className="media-upload-row" style={{ marginBottom: 16 }}>
            {resolveMediaUrl(draft.profile.logoUrl || committedSettings.profile.logoUrl) ? (
              <img
                src={resolveMediaUrl(draft.profile.logoUrl || committedSettings.profile.logoUrl)!}
                alt="School crest"
                className="media-logo-preview"
              />
            ) : (
              <div
                className="media-logo-preview"
                style={{
                  display: 'grid',
                  placeItems: 'center',
                  fontWeight: 800,
                  fontSize: 20,
                  color: '#3177df',
                }}
              >
                {(draft.profile.schoolName || 'E').slice(0, 1).toUpperCase()}
              </div>
            )}
            <div style={{ flex: 1 }}>
              <strong style={{ fontSize: 13 }}>School Crest / Logo</strong>
              <div className="muted" style={{ fontSize: 12 }}>
                PNG, JPEG, or WebP (max 2 MB). Shown in the portal sidebar and official report cards.
              </div>
            </div>
            <label className="btn" style={{ cursor: uploadingLogo ? 'wait' : 'pointer' }}>
              {uploadingLogo ? 'Uploading…' : 'Upload Logo'}
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                disabled={uploadingLogo}
                onChange={(e) => void handleLogoUpload(e)}
                style={{ display: 'none' }}
              />
            </label>
          </div>

          <div className="settings-grid">
            <label className="field">
              <span>School Name *</span>
              <input
                type="text"
                value={draft.profile.schoolName}
                aria-invalid={Boolean(getError('profile.schoolName'))}
                onChange={(e) => updateProfile('schoolName', e.target.value)}
              />
              {getError('profile.schoolName') && (
                <span className="field-error">{getError('profile.schoolName')}</span>
              )}
            </label>

            <label className="field">
              <span>Location *</span>
              <input
                type="text"
                value={draft.profile.location}
                aria-invalid={Boolean(getError('profile.location'))}
                onChange={(e) => updateProfile('location', e.target.value)}
              />
              {getError('profile.location') && (
                <span className="field-error">{getError('profile.location')}</span>
              )}
            </label>

            <label className="field">
              <span>Institution Code *</span>
              <input
                type="text"
                value={draft.profile.institutionCode}
                aria-invalid={Boolean(getError('profile.institutionCode'))}
                onChange={(e) => updateProfile('institutionCode', e.target.value)}
              />
              {getError('profile.institutionCode') && (
                <span className="field-error">{getError('profile.institutionCode')}</span>
              )}
            </label>

            <label className="field">
              <span>School Motto</span>
              <input
                type="text"
                maxLength={120}
                value={draft.profile.motto}
                aria-invalid={Boolean(getError('profile.motto'))}
                onChange={(e) => updateProfile('motto', e.target.value)}
              />
              {getError('profile.motto') && (
                <span className="field-error">{getError('profile.motto')}</span>
              )}
            </label>

            <label className="field">
              <span>Contact Email *</span>
              <input
                type="email"
                value={draft.profile.contactEmail}
                aria-invalid={Boolean(getError('profile.contactEmail'))}
                onChange={(e) => updateProfile('contactEmail', e.target.value)}
              />
              {getError('profile.contactEmail') && (
                <span className="field-error">{getError('profile.contactEmail')}</span>
              )}
            </label>

            <label className="field">
              <span>Contact Phone *</span>
              <input
                type="tel"
                value={draft.profile.contactPhone}
                aria-invalid={Boolean(getError('profile.contactPhone'))}
                onChange={(e) => updateProfile('contactPhone', e.target.value)}
              />
              {getError('profile.contactPhone') && (
                <span className="field-error">{getError('profile.contactPhone')}</span>
              )}
            </label>

            <label className="field">
              <span>Headmaster Name *</span>
              <input
                type="text"
                value={draft.profile.headmasterName}
                aria-invalid={Boolean(getError('profile.headmasterName'))}
                onChange={(e) => updateProfile('headmasterName', e.target.value)}
              />
              {getError('profile.headmasterName') && (
                <span className="field-error">{getError('profile.headmasterName')}</span>
              )}
            </label>

            <label className="field">
              <span>Bursar Name *</span>
              <input
                type="text"
                value={draft.profile.bursarName}
                aria-invalid={Boolean(getError('profile.bursarName'))}
                onChange={(e) => updateProfile('bursarName', e.target.value)}
              />
              {getError('profile.bursarName') && (
                <span className="field-error">{getError('profile.bursarName')}</span>
              )}
            </label>

            <div className="field full">
              <span>Brand Accent Color</span>
              <div className="swatch-row">
                {BRAND_SWATCHES.map((swatch) => (
                  <button
                    key={swatch.hex}
                    type="button"
                    className={`swatch-btn ${draft.profile.brandColor.toLowerCase() === swatch.hex.toLowerCase() ? 'active' : ''}`}
                    style={{ '--swatch': swatch.hex } as React.CSSProperties}
                    title={`${swatch.name} (${swatch.hex})`}
                    aria-label={`Select ${swatch.name}`}
                    onClick={() => updateProfile('brandColor', swatch.hex)}
                  />
                ))}
                <label className="color-picker-wrap">
                  <input
                    type="color"
                    aria-label="Custom brand accent color"
                    value={
                      /^#[0-9a-fA-F]{6}$/.test(draft.profile.brandColor)
                        ? draft.profile.brandColor
                        : '#3177df'
                    }
                    onChange={(e) => updateProfile('brandColor', e.target.value)}
                  />
                  <span>{draft.profile.brandColor}</span>
                </label>
              </div>
              {getError('profile.brandColor') && (
                <span className="field-error">{getError('profile.brandColor')}</span>
              )}
            </div>
          </div>
        </section>
      )}

      {activeTab === 'academic' && (
        <section className="card">
          <div className="card-head">
            <div>
              <h2>Academic Calendar & Grading Scale</h2>
              <p>
                Assessment weights and grade boundaries apply immediately to results entry and
                re-grade existing result records upon save.
              </p>
            </div>
          </div>

          <div className="settings-grid">
            <label className="field">
              <span>Academic Year *</span>
              <input
                type="text"
                placeholder="2026/27"
                value={draft.academic.academicYear}
                aria-invalid={Boolean(getError('academic.academicYear'))}
                onChange={(e) => updateAcademic('academicYear', e.target.value)}
              />
              {getError('academic.academicYear') && (
                <span className="field-error">{getError('academic.academicYear')}</span>
              )}
            </label>

            <label className="field">
              <span>Current Term *</span>
              <select
                value={draft.academic.currentTerm}
                onChange={(e) => updateAcademic('currentTerm', e.target.value)}
              >
                {(draft.academic.terms || ['Term 1', 'Term 2', 'Term 3']).map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </label>

            <label className="field">
              <span>Term Start Date *</span>
              <input
                type="date"
                value={draft.academic.termStartDate}
                aria-invalid={Boolean(getError('academic.termStartDate'))}
                onChange={(e) => updateAcademic('termStartDate', e.target.value)}
              />
              {getError('academic.termStartDate') && (
                <span className="field-error">{getError('academic.termStartDate')}</span>
              )}
            </label>

            <label className="field">
              <span>Term End Date *</span>
              <input
                type="date"
                value={draft.academic.termEndDate}
                aria-invalid={Boolean(getError('academic.termEndDate'))}
                onChange={(e) => updateAcademic('termEndDate', e.target.value)}
              />
              {getError('academic.termEndDate') && (
                <span className="field-error">{getError('academic.termEndDate')}</span>
              )}
            </label>

            <label className="field">
              <span>Continuous Assessment (CA) Weight (%) *</span>
              <input
                type="number"
                min="0"
                max="100"
                value={draft.academic.caWeight}
                aria-invalid={Boolean(
                  getError('academic.caWeight') || getError('academic.weightsSum'),
                )}
                onChange={(e) =>
                  updateAcademic('caWeight', e.target.value === '' ? '' : Number(e.target.value))
                }
              />
              {getError('academic.caWeight') && (
                <span className="field-error">{getError('academic.caWeight')}</span>
              )}
            </label>

            <label className="field">
              <span>End-of-Term Exam Weight (%) *</span>
              <input
                type="number"
                min="0"
                max="100"
                value={draft.academic.examWeight}
                aria-invalid={Boolean(
                  getError('academic.examWeight') || getError('academic.weightsSum'),
                )}
                onChange={(e) =>
                  updateAcademic('examWeight', e.target.value === '' ? '' : Number(e.target.value))
                }
              />
              {getError('academic.examWeight') && (
                <span className="field-error">{getError('academic.examWeight')}</span>
              )}
            </label>

            <div className="field full">
              <div className={`weight-summary ${weightSum === 100 ? 'ok' : 'bad'}`}>
                <span>Combined Assessment Total:</span>
                <strong>{weightSum}% / 100%</strong>
              </div>
              {getError('academic.weightsSum') && (
                <span className="field-error">{getError('academic.weightsSum')}</span>
              )}
            </div>

            <div className="field full">
              <span>Grade Thresholds (Must satisfy 100 &gt; A &gt; B &gt; C &gt; D &gt; 0)</span>
              <div className="thresholds-grid">
                {(['A', 'B', 'C', 'D'] as const).map((g) => (
                  <label className="threshold-box" key={g}>
                    <span>Grade {g} (&gt;=)</span>
                    <input
                      type="number"
                      min="1"
                      max="99"
                      value={draft.academic.thresholds[g]}
                      aria-invalid={Boolean(getError('academic.thresholds'))}
                      onChange={(e) => updateThreshold(g, e.target.value)}
                    />
                  </label>
                ))}
                <div className="threshold-box readonly">
                  <span>Grade E (&lt;)</span>
                  <div className="threshold-static">{draft.academic.thresholds.D || 0}</div>
                </div>
              </div>
              {getError('academic.thresholds') && (
                <span className="field-error">{getError('academic.thresholds')}</span>
              )}
            </div>
          </div>
        </section>
      )}

      {activeTab === 'finance' && (
        <section className="card">
          <div className="card-head">
            <div>
              <h2>Finance & Billing Configuration</h2>
              <p>Currency formatting, invoice numbering, Mobile Money merchant, and grace periods.</p>
            </div>
          </div>

          <div className="settings-grid">
            <label className="field">
              <span>Currency Code *</span>
              <select
                value={draft.finance.currencyCode}
                onChange={(e) => updateFinance('currencyCode', e.target.value as CurrencyCode)}
              >
                {CURRENCY_CODES.map((code) => (
                  <option key={code} value={code}>
                    {code}
                  </option>
                ))}
              </select>
            </label>

            <label className="field">
              <span>Default Term Fee ({draft.finance.currencyCode}) *</span>
              <input
                type="number"
                min="0"
                step="any"
                value={draft.finance.defaultTermFee}
                aria-invalid={Boolean(getError('finance.defaultTermFee'))}
                onChange={(e) =>
                  updateFinance(
                    'defaultTermFee',
                    e.target.value === '' ? '' : Number(e.target.value),
                  )
                }
              />
              {getError('finance.defaultTermFee') && (
                <span className="field-error">{getError('finance.defaultTermFee')}</span>
              )}
            </label>

            <label className="field">
              <span>Payment Grace Period (Days, 0–180) *</span>
              <input
                type="number"
                min="0"
                max="180"
                value={draft.finance.paymentGraceDays}
                aria-invalid={Boolean(getError('finance.paymentGraceDays'))}
                onChange={(e) =>
                  updateFinance(
                    'paymentGraceDays',
                    e.target.value === '' ? '' : Number(e.target.value),
                  )
                }
              />
              {getError('finance.paymentGraceDays') && (
                <span className="field-error">{getError('finance.paymentGraceDays')}</span>
              )}
            </label>

            <label className="field">
              <span>Late Fee Penalty (%, 0–50) *</span>
              <input
                type="number"
                min="0"
                max="50"
                step="any"
                value={draft.finance.lateFeePenaltyPercent}
                aria-invalid={Boolean(getError('finance.lateFeePenaltyPercent'))}
                onChange={(e) =>
                  updateFinance(
                    'lateFeePenaltyPercent',
                    e.target.value === '' ? '' : Number(e.target.value),
                  )
                }
              />
              {getError('finance.lateFeePenaltyPercent') && (
                <span className="field-error">{getError('finance.lateFeePenaltyPercent')}</span>
              )}
            </label>

            <label className="field">
              <span>Invoice Prefix (2–8 Uppercase Alphanumeric) *</span>
              <input
                type="text"
                maxLength={8}
                value={draft.finance.invoicePrefix}
                aria-invalid={Boolean(getError('finance.invoicePrefix'))}
                onChange={(e) => updateFinance('invoicePrefix', e.target.value.toUpperCase())}
              />
              {getError('finance.invoicePrefix') && (
                <span className="field-error">{getError('finance.invoicePrefix')}</span>
              )}
            </label>

            <label className="field">
              <span>Receipt Prefix (2–8 Uppercase Alphanumeric) *</span>
              <input
                type="text"
                maxLength={8}
                value={draft.finance.receiptPrefix}
                aria-invalid={Boolean(getError('finance.receiptPrefix'))}
                onChange={(e) => updateFinance('receiptPrefix', e.target.value.toUpperCase())}
              />
              {getError('finance.receiptPrefix') && (
                <span className="field-error">{getError('finance.receiptPrefix')}</span>
              )}
            </label>

            <div className="field full">
              <span>Accepted Payment Channels (At least 1 required) *</span>
              <div className="channel-checks">
                {PAYMENT_CHANNELS.map((ch) => {
                  const checked = (draft.finance.acceptedChannels || []).includes(ch);
                  return (
                    <label className={`check-chip ${checked ? 'checked' : ''}`} key={ch}>
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleChannel(ch)}
                      />
                      <span>{ch}</span>
                    </label>
                  );
                })}
              </div>
              {getError('finance.acceptedChannels') && (
                <span className="field-error">{getError('finance.acceptedChannels')}</span>
              )}
            </div>

            <label className="field">
              <span>Mobile Money Provider</span>
              <select
                value={draft.finance.momoProvider}
                onChange={(e) => updateFinance('momoProvider', e.target.value as MomoProvider)}
              >
                {MOMO_PROVIDERS.map((prov) => (
                  <option key={prov} value={prov}>
                    {prov}
                  </option>
                ))}
              </select>
            </label>

            <label className="field">
              <span>
                MoMo Merchant ID{' '}
                {(draft.finance.acceptedChannels || []).includes('Mobile Money') ? '*' : '(Optional)'}
              </span>
              <input
                type="text"
                value={draft.finance.momoMerchantId}
                aria-invalid={Boolean(getError('finance.momoMerchantId'))}
                onChange={(e) => updateFinance('momoMerchantId', e.target.value)}
              />
              {getError('finance.momoMerchantId') && (
                <span className="field-error">{getError('finance.momoMerchantId')}</span>
              )}
            </label>

            <div className="field full">
              <label className="toggle-row">
                <div>
                  <strong>Allow Part Payment</strong>
                  <p>Permit guardians to pay term fees in instalments before final clearance.</p>
                </div>
                <input
                  type="checkbox"
                  className="toggle-input"
                  checked={Boolean(draft.finance.allowPartPayment)}
                  onChange={(e) => updateFinance('allowPartPayment', e.target.checked)}
                />
              </label>
            </div>
          </div>
        </section>
      )}

      {activeTab === 'controls' && (
        <section className="card">
          <div className="card-head">
            <div>
              <h2>Notifications & Portal Controls</h2>
              <p>Adjust table density, CSV export access, school-wide banner notices, and alerts.</p>
            </div>
          </div>

          <div className="settings-grid">
            <label className="field">
              <span>Default Rows Per Page</span>
              <select
                value={draft.controls.rowsPerPageDefault}
                onChange={(e) =>
                  updateControls('rowsPerPageDefault', Number(e.target.value) as PageSizeOption)
                }
              >
                {ALLOWED_PAGE_SIZES.map((size) => (
                  <option key={size} value={size}>
                    {size} rows
                  </option>
                ))}
              </select>
            </label>

            <label className="field full">
              <div className="field-label-row">
                <span>Portal Announcement Banner (Optional, max 160 chars)</span>
                <small className="char-count">
                  {String(draft.controls.portalNotice || '').length} / 160
                </small>
              </div>
              <textarea
                maxLength={160}
                placeholder="Example: Term 1 examinations begin Monday 7 Dec. Please settle fee balances by Friday."
                value={draft.controls.portalNotice}
                aria-invalid={Boolean(getError('controls.portalNotice'))}
                onChange={(e) => updateControls('portalNotice', e.target.value)}
              />
              {getError('controls.portalNotice') && (
                <span className="field-error">{getError('controls.portalNotice')}</span>
              )}
            </label>

            <div className="field full toggle-stack">
              <label className="toggle-row">
                <div>
                  <strong>Compact Workspace Mode</strong>
                  <p>Tighten table rows and card padding to display more records per screen.</p>
                </div>
                <input
                  type="checkbox"
                  className="toggle-input"
                  checked={Boolean(draft.controls.compactMode)}
                  onChange={(e) => updateControls('compactMode', e.target.checked)}
                />
              </label>

              <label className="toggle-row">
                <div>
                  <strong>Enable CSV Export</strong>
                  <p>Allow staff roles to download filtered records and reports as CSV files.</p>
                </div>
                <input
                  type="checkbox"
                  className="toggle-input"
                  checked={Boolean(draft.controls.enableCsvExport)}
                  onChange={(e) => updateControls('enableCsvExport', e.target.checked)}
                />
              </label>

              <label className="toggle-row">
                <div>
                  <strong>SMS Fee Reminders</strong>
                  <p>Flag overdue and part-paid fee accounts for guardian SMS reminders.</p>
                </div>
                <input
                  type="checkbox"
                  className="toggle-input"
                  checked={Boolean(draft.controls.smsFeeReminders)}
                  onChange={(e) => updateControls('smsFeeReminders', e.target.checked)}
                />
              </label>

              <label className="toggle-row">
                <div>
                  <strong>SMS Attendance Alerts</strong>
                  <p>Alert guardians when a student is marked Absent or Late during roll call.</p>
                </div>
                <input
                  type="checkbox"
                  className="toggle-input"
                  checked={Boolean(draft.controls.smsAttendanceAlerts)}
                  onChange={(e) => updateControls('smsAttendanceAlerts', e.target.checked)}
                />
              </label>

              <label className="toggle-row">
                <div>
                  <strong>Weekly Leadership Email Digest</strong>
                  <p>Summarize enrolment, attendance, and fee collection metrics every Friday.</p>
                </div>
                <input
                  type="checkbox"
                  className="toggle-input"
                  checked={Boolean(draft.controls.emailWeeklyDigest)}
                  onChange={(e) => updateControls('emailWeeklyDigest', e.target.checked)}
                />
              </label>

              <label className="toggle-row danger-row">
                <div>
                  <strong>Portal Maintenance Lock</strong>
                  <p>
                    Display a maintenance banner and enforce read-only mode on both UI and backend
                    API for non-Headmaster roles.
                  </p>
                </div>
                <input
                  type="checkbox"
                  className="toggle-input"
                  checked={Boolean(draft.controls.portalMaintenanceLock)}
                  onChange={(e) => updateControls('portalMaintenanceLock', e.target.checked)}
                />
              </label>

              {getStoredSession() && (
                <div className="media-upload-row" style={{ marginTop: 8 }}>
                  <div style={{ flex: 1 }}>
                    <strong style={{ fontSize: 13 }}>Run Notification Dispatch Now</strong>
                    <div className="muted" style={{ fontSize: 12 }}>
                      Trigger enabled SMS reminders or the weekly Google SMTP digest immediately
                      (save toggle changes first).
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="btn"
                      disabled={Boolean(dispatchingType) || !committedSettings.controls.smsFeeReminders}
                      onClick={() => void handleDispatchNotification('FEE_REMINDERS')}
                    >
                      {dispatchingType === 'FEE_REMINDERS' ? 'Sending…' : 'Send Fee Reminders'}
                    </button>
                    <button
                      type="button"
                      className="btn"
                      disabled={Boolean(dispatchingType) || !committedSettings.controls.smsAttendanceAlerts}
                      onClick={() => void handleDispatchNotification('ATTENDANCE_ALERTS')}
                    >
                      {dispatchingType === 'ATTENDANCE_ALERTS' ? 'Sending…' : 'Send Attendance Alerts'}
                    </button>
                    <button
                      type="button"
                      className="btn primary"
                      disabled={Boolean(dispatchingType) || !committedSettings.controls.emailWeeklyDigest}
                      onClick={() => void handleDispatchNotification('WEEKLY_DIGEST')}
                    >
                      {dispatchingType === 'WEEKLY_DIGEST' ? 'Sending…' : 'Send Weekly Digest'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {activeTab === 'data' && (
        <div className="data-audit-stack">
          <section className="card">
            <div className="card-head">
              <div>
                <h2>Local Storage & Backup</h2>
                <p>
                  Monitor browser storage footprint, export full JSON backups, or reset demo data.
                </p>
              </div>
              <Badge value={storageStats.statusLabel} tone={storageStats.tone} />
            </div>

            <div className="storage-meter">
              <div className="storage-meter-top">
                <span>
                  Used: <strong>{storageStats.displaySize}</strong> of ~5.0 MB local quota
                </span>
                <strong>{storageStats.percent}%</strong>
              </div>
              <div className="hbar-track">
                <div
                  className={`hbar-fill ${storageStats.tone}`}
                  style={{ width: `${Math.min(100, Math.max(1, storageStats.percent))}%` }}
                />
              </div>
            </div>

            <div className="collection-counts">
              {storageStats.collections.map(([name, count]) => (
                <div className="count-pill" key={name}>
                  <span>{name}</span>
                  <strong>{count.toLocaleString()}</strong>
                </div>
              ))}
            </div>

            <div className="data-actions-row">
              <button type="button" className="btn primary" onClick={handleExportBackup}>
                Export Full JSON Backup
              </button>
              <button
                type="button"
                className="btn danger"
                onClick={() => setResetModalOpen(true)}
              >
                Reset Demo Data...
              </button>
            </div>
          </section>

          <section className="card">
            <div className="card-head">
              <div>
                <h2>Settings Change Audit Trail</h2>
                <p>
                  Recent configuration changes stored locally ({auditEntries.length} /{' '}
                  {MAX_SETTINGS_AUDIT})
                </p>
              </div>
            </div>

            {auditEntries.length > 0 ? (
              <div className="audit-list">
                {auditEntries.map((entry) => (
                  <article className="audit-item" key={entry.id}>
                    <div className="audit-top">
                      <strong>{entry.summary || 'Updated settings'}</strong>
                      <time>{formatShortDateTime(entry.timestamp)}</time>
                    </div>
                    <div className="audit-actor">
                      {entry.actor || 'Headmaster'} · {entry.role || 'Headmaster'}
                    </div>
                    {Array.isArray(entry.changes) && entry.changes.length > 0 && (
                      <ul className="audit-diffs">
                        {entry.changes.map((chg, idx) => (
                          <li key={`${entry.id}-${idx}`}>
                            <span className="diff-field">{chg.field}:</span>{' '}
                            <span className="diff-from">{chg.from}</span>{' '}
                            <span aria-hidden="true">→</span>{' '}
                            <span className="diff-to">{chg.to}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </article>
                ))}
              </div>
            ) : (
              <EmptyState
                title="No settings changes recorded yet"
                description="Saved configuration updates will appear here with field-level diffs."
              />
            )}
          </section>
        </div>
      )}

      <ConfirmModal
        isOpen={resetModalOpen}
        title="Reset all demo records & settings?"
        message="This replaces all local students, staff, results, fees, payments, snapshots, and custom school settings with the original EduPulse Ghana demo seed."
        confirmLabel="Reset Demo Data"
        tone="danger"
        requireText="RESET"
        placeholder="Type RESET"
        onConfirm={handleConfirmReset}
        onCancel={() => setResetModalOpen(false)}
      />
    </div>
  );
}
