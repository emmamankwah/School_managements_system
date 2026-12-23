import React, { useId, useState } from 'react';
import {
  importCsvToBackend,
  type CsvImportDryRunResult,
  type CsvImportTarget,
} from '../apiClient';
import { useOverlayBehavior } from '../utils';

const CSV_TEMPLATES: Record<CsvImportTarget, { filename: string; columns: string; sample: string }> = {
  students: {
    filename: 'edupulse-students-template.csv',
    columns: 'studentCode,fullName,className,guardianName,guardianPhone,status',
    sample:
      'studentCode,fullName,className,guardianName,guardianPhone,status\n' +
      'EP-2026-101,Kwabena Asante,JHS 1,Abena Asante,024 555 0144,Active\n' +
      'EP-2026-102,Efua Osei,JHS 2,Kofi Osei,054 555 0192,Active\n',
  },
  teachers: {
    filename: 'edupulse-teachers-template.csv',
    columns: 'teacherCode,fullName,subject,className,phone,status',
    sample:
      'teacherCode,fullName,subject,className,phone,status\n' +
      'TCH-201,Mr. Daniel Boateng,Mathematics,JHS 1,024 555 0211,Active\n' +
      'TCH-202,Ms. Grace Tetteh,Integrated Science,JHS 2,020 555 0299,Active\n',
  },
  results: {
    filename: 'edupulse-results-template.csv',
    columns: 'studentCode,subject,term,caScore,examScore',
    sample:
      'studentCode,subject,term,caScore,examScore\n' +
      'EP-2024-001,Mathematics,Term 1,35,52\n' +
      'EP-2024-001,English Language,Term 1,32,48\n',
  },
};

export interface CsvImportModalProps {
  isOpen: boolean;
  target: CsvImportTarget;
  onClose: () => void;
  onImported: (importedCount: number) => Promise<void> | void;
}

export default function CsvImportModal({
  isOpen,
  target,
  onClose,
  onImported,
}: CsvImportModalProps) {
  const titleId = useId();
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [csvText, setCsvText] = useState('');
  const [preview, setPreview] = useState<CsvImportDryRunResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useOverlayBehavior(isOpen, onClose);

  if (!isOpen) return null;

  const tpl = CSV_TEMPLATES[target];
  const label = target === 'students' ? 'Students' : target === 'teachers' ? 'Teachers' : 'Exam Results';

  const handleDownloadTemplate = () => {
    const blob = new Blob([tpl.sample], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = tpl.filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] || null;
    setSelectedFile(file);
    setPreview(null);
    setError(null);
  };

  const handleDryRun = async () => {
    if (!selectedFile && !csvText.trim()) {
      setError('Select a .csv file or paste CSV rows first.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await importCsvToBackend({
        target,
        ...(selectedFile ? { file: selectedFile } : { csvText }),
        dryRun: true,
      });
      setPreview(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to validate CSV file.');
    } finally {
      setBusy(false);
    }
  };

  const handleCommitImport = async () => {
    if (!selectedFile && !csvText.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const res = await importCsvToBackend({
        target,
        ...(selectedFile ? { file: selectedFile } : { csvText }),
        dryRun: false,
      });
      await onImported(res.importedCount);
      setSelectedFile(null);
      setCsvText('');
      setPreview(null);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'CSV import failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        style={{ maxWidth: 680 }}
      >
        <div className="modal-head">
          <h2 id={titleId}>Bulk Import {label} (CSV)</h2>
          <button type="button" className="modal-close-btn" onClick={onClose} aria-label="Close">
            ×
          </button>
        </div>

        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="csv-template-box">
            <div>
              <strong style={{ fontSize: 13 }}>Expected CSV Columns</strong>
              <div className="muted" style={{ fontSize: 12, marginTop: 2 }}>
                <code>{tpl.columns}</code>
              </div>
            </div>
            <button type="button" className="btn" onClick={handleDownloadTemplate}>
              Download Template
            </button>
          </div>

          <label className="field">
            <span>Upload CSV File (.csv, max 2 MB)</span>
            <input type="file" accept=".csv,text/csv" onChange={handleFileChange} />
          </label>

          {!selectedFile && (
            <label className="field">
              <span>Or paste CSV rows directly</span>
              <textarea
                rows={4}
                className="input"
                style={{ height: 'auto', padding: 10, fontFamily: 'monospace', fontSize: 12 }}
                placeholder={tpl.sample}
                value={csvText}
                onChange={(e) => {
                  setCsvText(e.target.value);
                  setPreview(null);
                }}
              />
            </label>
          )}

          {error && (
            <div role="alert" className="badge red" style={{ padding: '8px 12px' }}>
              {error}
            </div>
          )}

          {preview && (
            <div className="csv-preview-box">
              <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', fontSize: 13 }}>
                <span>
                  Total rows: <strong>{preview.totalRows}</strong>
                </span>
                <span style={{ color: '#166534' }}>
                  Valid: <strong>{preview.validCount}</strong>
                </span>
                {preview.errorCount > 0 && (
                  <span style={{ color: '#b91c1c' }}>
                    Errors: <strong>{preview.errorCount}</strong>
                  </span>
                )}
              </div>

              {preview.errors.length > 0 && (
                <ul className="csv-error-list">
                  {preview.errors.slice(0, 8).map((e, i) => (
                    <li key={i}>
                      Row {e.row}: {e.message}
                    </li>
                  ))}
                </ul>
              )}

              {preview.preview.length > 0 && (
                <div style={{ overflowX: 'auto' }}>
                  <table className="table" style={{ fontSize: 12 }}>
                    <thead>
                      <tr>
                        {Object.keys(preview.preview[0])
                          .filter((k) => k !== 'studentId')
                          .slice(0, 5)
                          .map((k) => (
                            <th key={k}>{k}</th>
                          ))}
                      </tr>
                    </thead>
                    <tbody>
                      {preview.preview.slice(0, 5).map((row, idx) => (
                        <tr key={idx}>
                          {Object.entries(row)
                            .filter(([k]) => k !== 'studentId')
                            .slice(0, 5)
                            .map(([k, v]) => (
                              <td key={k}>{String(v ?? '')}</td>
                            ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="modal-foot">
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="btn"
            disabled={busy || (!selectedFile && !csvText.trim())}
            onClick={() => void handleDryRun()}
          >
            {busy ? 'Validating…' : 'Validate & Preview'}
          </button>
          <button
            type="button"
            className="btn primary"
            disabled={busy || !preview || preview.validCount === 0}
            onClick={() => void handleCommitImport()}
          >
            {busy ? 'Importing…' : `Import ${preview?.validCount ?? 0} Valid Row(s)`}
          </button>
        </div>
      </div>
    </div>
  );
}
