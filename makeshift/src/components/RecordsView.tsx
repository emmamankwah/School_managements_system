import React, { useDeferredValue, useEffect, useId, useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  getStoredSession,
  resolveMediaUrl,
  uploadMediaFile,
  type CsvImportTarget,
} from '../apiClient';
import { DEFAULT_SETTINGS, PAGE_ALIASES, RECORD_CONFIG } from '../data';
import {
  DB_QUERY_KEY,
  useDeleteRecordMutation,
  useSaveRecordMutation,
  type StorageErrorHandler,
} from '../queries';
import {
  computeResultMetrics,
  exportCsv,
  fieldLabel,
  formatCurrency,
  generateId,
  parseCurrency,
  safeNumber,
  useOverlayBehavior,
} from '../utils';
import CsvImportModal from './CsvImportModal';
import { Badge, ConfirmModal, EmptyState, Pagination } from './UiPrimitives';
import type {
  AnyRecord,
  CollectionKey,
  EduPulseDb,
  PageSizeOption,
  PortalPage,
  RecordConfigKey,
  Role,
  SchoolSettings,
  ToastTone,
} from '../types';

interface RecordModalProps {
  record: Record<string, unknown>;
  fields: readonly string[];
  store: CollectionKey;
  settings?: SchoolSettings;
  onClose: () => void;
  onSave: (record: AnyRecord) => void;
  onPhotoUploaded?: (url: string) => void;
}

function RecordModal({
  record,
  fields,
  store,
  settings,
  onClose,
  onSave,
  onPhotoUploaded,
}: RecordModalProps) {
  const [draft, setDraft] = useState<Record<string, unknown>>(() => ({ ...record }));
  const [statusTouched, setStatusTouched] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const savingRef = useRef(false);
  const titleId = useId();

  useOverlayBehavior(true, onClose);

  const caMax = safeNumber(settings?.academic?.caWeight, DEFAULT_SETTINGS.academic.caWeight);
  const examMax = safeNumber(settings?.academic?.examWeight, DEFAULT_SETTINGS.academic.examWeight);
  const currencyCode = settings?.finance?.currencyCode || 'GHS';

  const paymentMethodOptions = useMemo(() => {
    const active: string[] = settings?.finance?.acceptedChannels
      ? [...settings.finance.acceptedChannels]
      : ['Mobile Money', 'Bank Transfer', 'Cash', 'Card'];
    const existing = String(record?.method || '').trim();
    if (existing && !active.includes(existing)) {
      return [...active, existing];
    }
    return active;
  }, [settings?.finance?.acceptedChannels, record?.method]);

  const resultPreview = useMemo(() => {
    if (store !== 'results') return null;
    return computeResultMetrics(draft, settings?.academic);
  }, [store, draft, settings]);

  const handleFieldChange = (field: string, rawValue: string) => {
    if (store === 'fees' && field === 'status') {
      setStatusTouched(true);
    }

    setDraft((prev) => {
      const next: Record<string, unknown> = { ...prev, [field]: rawValue };
      if (store === 'results' && (field === 'ca' || field === 'exam')) {
        const metrics = computeResultMetrics(next, settings?.academic);
        next.total = metrics.total;
        next.grade = metrics.grade;
      }
      if (store === 'fees' && (field === 'amount' || field === 'paid')) {
        const amt = parseCurrency(next.amount);
        const paid = parseCurrency(next.paid);
        const bal = Math.max(0, amt - paid);
        next.balance = formatCurrency(bal, currencyCode);
        if (!statusTouched) {
          next.status = amt > 0 && bal === 0 ? 'Paid' : paid > 0 ? 'Part-paid' : 'Overdue';
        }
      }
      return next;
    });

    if (errors[field]) {
      setErrors((prev) => {
        const copy = { ...prev };
        delete copy[field];
        return copy;
      });
    }
  };

  const validateAndSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (savingRef.current) return;

    const nextErrors: Record<string, string> = {};
    if (fields.includes('name') && !String(draft.name || '').trim()) {
      nextErrors.name = 'Name is required.';
    }
    if (store === 'results') {
      const caVal = safeNumber(draft.ca, NaN);
      const examVal = safeNumber(draft.exam, NaN);
      if (Number.isNaN(caVal) || caVal < 0 || caVal > caMax) {
        nextErrors.ca = `CA score must be between 0 and ${caMax}.`;
      }
      if (Number.isNaN(examVal) || examVal < 0 || examVal > examMax) {
        nextErrors.exam = `Exam score must be between 0 and ${examMax}.`;
      }
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    savingRef.current = true;
    const payload: Record<string, unknown> = { ...draft };
    const activeTerm = settings?.academic?.currentTerm || 'Term 1';

    if (store === 'results') {
      const metrics = computeResultMetrics(payload, settings?.academic);
      payload.ca = metrics.ca;
      payload.exam = metrics.exam;
      payload.total = metrics.total;
      payload.grade = metrics.grade;
      if (!String(payload.term || '').trim()) {
        payload.term = activeTerm;
      }
    }

    if (store === 'attendance' && !String(payload.term || '').trim()) {
      payload.term = activeTerm;
    }

    if (store === 'fees') {
      const amt = parseCurrency(payload.amount);
      const paid = parseCurrency(payload.paid);
      const bal = Math.max(0, amt - paid);
      payload.amount = formatCurrency(amt, currencyCode);
      payload.paid = formatCurrency(paid, currencyCode);
      payload.balance = formatCurrency(bal, currencyCode);
      if (!statusTouched) {
        payload.status = amt > 0 && bal === 0 ? 'Paid' : paid > 0 ? 'Part-paid' : 'Overdue';
      }
      if (!String(payload.term || '').trim()) {
        payload.term = activeTerm;
      }
    }

    if (store === 'payments') {
      const amt = parseCurrency(payload.amount);
      payload.amount = formatCurrency(amt, currencyCode);
      if (!String(payload.term || '').trim()) {
        payload.term = activeTerm;
      }
    }

    if (!String(payload.id || '').trim()) {
      const prefix =
        store === 'fees'
          ? settings?.finance?.invoicePrefix || 'INV'
          : store === 'payments'
            ? settings?.finance?.receiptPrefix || 'TXN'
            : store.slice(0, 3).toUpperCase();
      payload.id = generateId(prefix);
    }

    onSave(payload as AnyRecord);
    savingRef.current = false;
  };

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <form
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onSubmit={validateAndSubmit}
        noValidate
      >
        <div className="modal-head">
          <h2 id={titleId}>{record.id ? 'Update record' : 'Add record'}</h2>
          <button
            type="button"
            className="modal-close-btn"
            onClick={onClose}
            aria-label="Close modal"
          >
            ×
          </button>
        </div>
        <div className="modal-body">
          <div className="form-grid">
            {fields.map((field) => {
              const isResultAuto = store === 'results' && (field === 'total' || field === 'grade');
              const isNumber = ['ca', 'exam', 'total'].includes(field);
              const rawVal =
                isResultAuto && resultPreview
                  ? resultPreview[field as 'total' | 'grade']
                  : (draft[field] ?? '');
              const val = String(rawVal);

              return (
                <label className="field" key={field}>
                  <span>{fieldLabel(field, settings)}</span>
                  {store === 'attendance' && field === 'status' ? (
                    <select
                      value={val || 'Present'}
                      onChange={(e) => handleFieldChange(field, e.target.value)}
                    >
                      <option value="Present">Present</option>
                      <option value="Late">Late</option>
                      <option value="Absent">Absent</option>
                    </select>
                  ) : store === 'fees' && field === 'status' ? (
                    <select
                      value={val || 'Part-paid'}
                      onChange={(e) => handleFieldChange(field, e.target.value)}
                    >
                      <option value="Paid">Paid</option>
                      <option value="Part-paid">Part-paid</option>
                      <option value="Overdue">Overdue</option>
                    </select>
                  ) : store === 'payments' && field === 'method' ? (
                    <select
                      value={val || paymentMethodOptions[0] || 'Mobile Money'}
                      onChange={(e) => handleFieldChange(field, e.target.value)}
                    >
                      {paymentMethodOptions.map((ch) => (
                        <option key={ch} value={ch}>
                          {ch}
                        </option>
                      ))}
                    </select>
                  ) : store === 'payments' && field === 'status' ? (
                    <select
                      value={val || 'Successful'}
                      onChange={(e) => handleFieldChange(field, e.target.value)}
                    >
                      <option value="Successful">Successful</option>
                      <option value="Pending">Pending</option>
                      <option value="Failed">Failed</option>
                    </select>
                  ) : (
                    <input
                      type={
                        isNumber
                          ? 'number'
                          : field === 'date' && store === 'attendance'
                            ? 'date'
                            : 'text'
                      }
                      min={field === 'ca' || field === 'exam' ? 0 : undefined}
                      max={field === 'ca' ? caMax : field === 'exam' ? examMax : undefined}
                      step={isNumber ? 'any' : undefined}
                      readOnly={isResultAuto}
                      aria-invalid={Boolean(errors[field])}
                      placeholder={field === 'id' ? 'Auto-generated if blank' : undefined}
                      value={val}
                      onChange={(e) => handleFieldChange(field, e.target.value)}
                    />
                  )}
                  {errors[field] && <span className="field-error">{errors[field]}</span>}
                </label>
              );
            })}
          </div>
          {(store === 'students' || store === 'teachers') && Boolean(record?.id) && getStoredSession() && (
            <div className="media-upload-row" style={{ marginTop: 12 }}>
              {resolveMediaUrl(String(draft.photoUrl || '')) ? (
                <img
                  src={resolveMediaUrl(String(draft.photoUrl || ''))!}
                  alt="Passport photo"
                  className="media-logo-preview"
                  style={{ borderRadius: '999px' }}
                />
              ) : (
                <div
                  className="media-logo-preview"
                  style={{ borderRadius: '999px', display: 'grid', placeItems: 'center', fontSize: 12, color: '#64748b' }}
                >
                  Photo
                </div>
              )}
              <div style={{ flex: 1 }}>
                <strong style={{ fontSize: 13 }}>Passport Photo</strong>
                <div className="muted" style={{ fontSize: 12 }}>
                  PNG, JPEG, or WebP (max 2 MB)
                </div>
              </div>
              <label className="btn" style={{ cursor: uploadingPhoto ? 'wait' : 'pointer' }}>
                {uploadingPhoto ? 'Uploading…' : 'Upload Photo'}
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  disabled={uploadingPhoto}
                  style={{ display: 'none' }}
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (!file) return;
                    setUploadingPhoto(true);
                    try {
                      const uploaded = await uploadMediaFile({
                        file,
                        category: store === 'students' ? 'STUDENT_PHOTO' : 'TEACHER_PHOTO',
                        entityId: String(record.id),
                      });
                      setDraft((prev) => ({ ...prev, photoUrl: uploaded.url }));
                      if (onPhotoUploaded) onPhotoUploaded(uploaded.url);
                    } finally {
                      setUploadingPhoto(false);
                    }
                  }}
                />
              </label>
            </div>
          )}
          {store === 'results' && resultPreview && (
            <div className="notice modal-calc-note">
              Calculated total: <strong>{resultPreview.total} / 100</strong> · Grade:{' '}
              <strong>{resultPreview.grade}</strong> (using active weights {caMax}/{examMax})
            </div>
          )}
        </div>
        <div className="modal-foot">
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn primary">
            Save record
          </button>
        </div>
      </form>
    </div>
  );
}

export interface RecordsViewProps {
  role: Role;
  page: PortalPage;
  db: EduPulseDb;
  settings?: SchoolSettings;
  showToast?: (message: string, tone?: ToastTone) => void;
  onStorageError?: StorageErrorHandler;
}

interface ModalState {
  record: Record<string, unknown>;
  sourceIndex: number | null;
}

interface DeleteTargetState {
  row: AnyRecord;
  sourceIndex: number;
}

export default function RecordsView({
  role,
  page,
  db,
  settings,
  showToast,
  onStorageError,
}: RecordsViewProps) {
  const key = (PAGE_ALIASES[page] || page) as RecordConfigKey;
  const setup = RECORD_CONFIG[key];

  const { saveRecord } = useSaveRecordMutation(onStorageError);
  const { deleteRecord } = useDeleteRecordMutation(onStorageError);
  const queryClient = useQueryClient();
  const [importOpen, setImportOpen] = useState(false);

  const defaultPageSize: PageSizeOption = settings?.controls?.rowsPerPageDefault || 25;
  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState<PageSizeOption>(defaultPageSize);
  const [modal, setModal] = useState<ModalState | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DeleteTargetState | null>(null);

  useEffect(() => {
    setQuery('');
    setCurrentPage(1);
    setModal(null);
    setDeleteTarget(null);
  }, [role, page]);

  useEffect(() => {
    setPageSize(defaultPageSize);
    setCurrentPage(1);
  }, [defaultPageSize]);

  useEffect(() => {
    setCurrentPage(1);
  }, [deferredQuery]);

  const profile = settings?.profile || DEFAULT_SETTINGS.profile;
  const academic = settings?.academic || DEFAULT_SETTINGS.academic;
  const controls = settings?.controls || DEFAULT_SETTINGS.controls;

  const store: CollectionKey | '' = setup ? setup[0] : '';
  const fields: readonly string[] = setup ? setup[1] : [];

  const importTarget: CsvImportTarget | null =
    store === 'students' || store === 'teachers' || store === 'results' ? store : null;
  const canImportCsv =
    Boolean(importTarget) &&
    Boolean(getStoredSession()) &&
    (role === 'Headmaster' || (role === 'Teacher' && importTarget === 'results'));

  const isMaintenanceLocked = Boolean(controls.portalMaintenanceLock) && role !== 'Headmaster';
  const canManage = ['Headmaster', 'Teacher', 'Bursar'].includes(role) && !isMaintenanceLocked;
  const csvEnabled = controls.enableCsvExport !== false;

  const filteredEntries = useMemo(() => {
    if (!store) return [];
    const rawRows = (Array.isArray(db?.[store]) ? db[store] : []) as unknown as AnyRecord[];
    const indexed = rawRows.map((row, sourceIndex) => ({ row, sourceIndex }));

    let scoped = indexed;
    if (role === 'Student') {
      scoped = indexed.filter(
        ({ row }) =>
          row?.name === 'Ama Serwaa Mensah' || store === 'calendar' || store === 'announcements',
      );
    } else if (role === 'Parent / Guardian') {
      scoped = indexed.filter(
        ({ row }) =>
          ['Ama Serwaa Mensah', 'Kofi Asante'].includes(String(row?.name || '')) ||
          store === 'calendar' ||
          store === 'announcements',
      );
    }

    const q = deferredQuery.trim().toLowerCase();
    if (!q) return scoped;
    return scoped.filter(({ row }) =>
      fields.some((f) => String(row?.[f] ?? '').toLowerCase().includes(q)),
    );
  }, [db, store, fields, role, deferredQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredEntries.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);

  const pagedEntries = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredEntries.slice(start, start + pageSize);
  }, [filteredEntries, safePage, pageSize]);

  if (!setup || !store) {
    return (
      <section className="card">
        <h2>{page}</h2>
        <p className="notice">This workspace is ready for the next module.</p>
      </section>
    );
  }

  const handleSaveRecord = (record: AnyRecord) => {
    const isCreate = modal?.sourceIndex === null || modal?.sourceIndex === undefined;
    saveRecord({ store, record, sourceIndex: isCreate ? null : (modal?.sourceIndex ?? null) });
    setModal(null);
    if (isCreate) {
      setCurrentPage(1);
    }
    if (showToast) {
      showToast(isCreate ? `Added record to ${page}.` : `Updated record in ${page}.`, 'success');
    }
  };

  const handleConfirmDelete = () => {
    if (!deleteTarget) return;
    deleteRecord({ store, sourceIndex: deleteTarget.sourceIndex });
    setDeleteTarget(null);
    if (showToast) {
      showToast(`Removed record from ${page}.`, 'default');
    }
  };

  const handleExportCsv = () => {
    if (!csvEnabled) {
      if (showToast) showToast('CSV export is currently disabled in School Settings.', 'warning');
      return;
    }
    const headerMap: Record<string, string> = {};
    for (const f of fields) {
      headerMap[f] = fieldLabel(f, settings);
    }
    exportCsv(
      fields,
      filteredEntries.map((entry) => entry.row),
      `edupulse-${store}`,
      headerMap,
    );
    if (showToast) {
      showToast(
        `Exported ${filteredEntries.length.toLocaleString()} ${store} records to CSV.`,
        'success',
      );
    }
  };

  const openAddModal = () => {
    const activeTerm = academic.currentTerm || 'Term 1';
    const defaults: Record<string, unknown> = {};
    if (store === 'fees') {
      defaults.term = activeTerm;
      defaults.amount = formatCurrency(
        settings?.finance?.defaultTermFee ?? 1250,
        settings?.finance?.currencyCode,
      );
      defaults.paid = formatCurrency(0, settings?.finance?.currencyCode);
      defaults.balance = defaults.amount;
      defaults.status = 'Overdue';
    } else if (store === 'attendance') {
      defaults.term = activeTerm;
      defaults.date = new Date().toISOString().slice(0, 10);
      defaults.status = 'Present';
    } else if (store === 'results') {
      defaults.term = activeTerm;
    } else if (store === 'payments') {
      defaults.term = activeTerm;
      defaults.method = settings?.finance?.acceptedChannels?.[0] || 'Mobile Money';
      defaults.status = 'Successful';
      defaults.date = new Date().toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });
    } else if (store === 'students' || store === 'teachers') {
      defaults.status = 'Active';
    } else if (store === 'announcements') {
      defaults.status = 'Published';
    }
    setModal({ record: defaults, sourceIndex: null });
  };

  return (
    <>
      <div className="page-head">
        <div>
          <div className="eyebrow">
            {profile.schoolName || 'Adom Academy'} · {academic.academicYear || '2026/27'}{' '}
            {academic.currentTerm || 'Term 1'}
          </div>
          <h1>{page}</h1>
          <p>Review and manage current school records.</p>
        </div>
        {canManage && (
          <div className="head-actions">
            <button type="button" className="btn primary" onClick={openAddModal}>
              + Add record
            </button>
          </div>
        )}
      </div>

      <section className="card">
        <div className="toolbar">
          <label className="search">
            <span aria-hidden="true">⌕</span>
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={`Search ${page.toLowerCase()}`}
              aria-label={`Search ${page}`}
            />
          </label>
          <div className="toolbar-actions">
            {query && (
              <button type="button" className="btn" onClick={() => setQuery('')}>
                Clear
              </button>
            )}
            {canImportCsv && (
              <button type="button" className="btn" onClick={() => setImportOpen(true)}>
                Import CSV
              </button>
            )}
            <button
              type="button"
              className="btn"
              disabled={!csvEnabled || filteredEntries.length === 0}
              title={
                !csvEnabled ? 'CSV export is disabled in Settings' : 'Download filtered rows as CSV'
              }
              onClick={handleExportCsv}
            >
              Export CSV
            </button>
          </div>
        </div>

        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                {fields.map((f) => (
                  <th key={f}>{fieldLabel(f, settings)}</th>
                ))}
                {canManage && <th>Actions</th>}
              </tr>
            </thead>
            <tbody>
              {pagedEntries.map(({ row, sourceIndex }) => (
                <tr key={`${String(row?.id || 'row')}-${sourceIndex}`}>
                  {fields.map((f) => {
                    const avatarSrc =
                      f === 'name' && (store === 'students' || store === 'teachers')
                        ? resolveMediaUrl(String(row?.photoUrl || ''))
                        : null;
                    return (
                      <td key={f}>
                        {avatarSrc && <img src={avatarSrc} alt="" className="record-avatar" />}
                        <Badge value={row?.[f]} />
                      </td>
                    );
                  })}
                  {canManage && (
                    <td className="row-actions-cell">
                      <button
                        type="button"
                        className="text-link"
                        onClick={() => setModal({ record: row, sourceIndex })}
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        className="text-link danger-link"
                        onClick={() => setDeleteTarget({ row, sourceIndex })}
                      >
                        Delete
                      </button>
                    </td>
                  )}
                </tr>
              ))}
              {pagedEntries.length === 0 && (
                <tr>
                  <td colSpan={fields.length + (canManage ? 1 : 0)}>
                    <EmptyState
                      title="No records match your search"
                      description={
                        query
                          ? `Try clearing "${query}" or broadening your search term.`
                          : `There are currently no ${page.toLowerCase()} records.`
                      }
                      actionLabel={query ? 'Clear search' : undefined}
                      onAction={query ? () => setQuery('') : undefined}
                    />
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <Pagination
          page={safePage}
          pageSize={pageSize}
          totalItems={filteredEntries.length}
          onPageChange={setCurrentPage}
          onPageSizeChange={(nextSize) => {
            setPageSize(nextSize);
            setCurrentPage(1);
          }}
        />
      </section>

      {modal && (
        <RecordModal
          record={modal.record}
          fields={fields}
          store={store}
          settings={settings}
          onClose={() => setModal(null)}
          onSave={handleSaveRecord}
          onPhotoUploaded={() => {
            void queryClient.invalidateQueries({ queryKey: DB_QUERY_KEY });
            if (showToast) showToast('Passport photo updated.', 'success');
          }}
        />
      )}

      {importTarget && (
        <CsvImportModal
          isOpen={importOpen}
          target={importTarget}
          onClose={() => setImportOpen(false)}
          onImported={async (count) => {
            await queryClient.invalidateQueries({ queryKey: DB_QUERY_KEY });
            if (showToast) {
              showToast(`Imported ${count} ${importTarget} record(s) from CSV.`, 'success');
            }
          }}
        />
      )}

      <ConfirmModal
        isOpen={Boolean(deleteTarget)}
        title="Delete record?"
        message={`Are you sure you want to remove "${String(deleteTarget?.row?.name || deleteTarget?.row?.id || 'this record')}" from ${page}?`}
        confirmLabel="Delete record"
        tone="danger"
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </>
  );
}
