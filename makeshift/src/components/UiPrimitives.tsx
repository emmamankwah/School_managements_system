import React, { useEffect, useId, useState } from 'react';
import { ALLOWED_PAGE_SIZES } from '../data';
import { useOverlayBehavior } from '../utils';
import type { PageSizeOption, ToastTone } from '../types';

export type BadgeTone = 'green' | 'amber' | 'red' | 'blue' | 'neutral';

export interface BadgeProps {
  value: unknown;
  tone?: BadgeTone;
}

export function Badge({ value, tone }: BadgeProps) {
  const text =
    value === null || value === undefined || value === ''
      ? '—'
      : typeof value === 'object'
        ? JSON.stringify(value)
        : String(value);

  if (tone) {
    return <span className={`badge ${tone}`}>{text}</span>;
  }

  let resolvedTone = '';
  if (/^(active|present|paid|successful|published|a)$/i.test(text)) {
    resolvedTone = 'green';
  } else if (/^(b|academic|meeting|examination)$/i.test(text)) {
    resolvedTone = 'blue';
  } else if (/^(late|part-paid|pending|c|d)$/i.test(text)) {
    resolvedTone = 'amber';
  } else if (/^(absent|overdue|restricted|failed|e|f)$/i.test(text)) {
    resolvedTone = 'red';
  }

  return resolvedTone ? <span className={`badge ${resolvedTone}`}>{text}</span> : <>{text}</>;
}

export interface ToastProps {
  message: string;
  tone?: ToastTone;
  onDismiss?: () => void;
}

export function Toast({ message, tone = 'default', onDismiss }: ToastProps) {
  if (!message) return null;
  return (
    <div className={`toast toast-${tone}`} role="status" aria-live="polite">
      <span className="toast-text">{message}</span>
      {onDismiss && (
        <button
          type="button"
          className="toast-close"
          onClick={onDismiss}
          aria-label="Dismiss notification"
        >
          ×
        </button>
      )}
    </div>
  );
}

export interface PaginationProps {
  page: number;
  pageSize: number;
  totalItems: number;
  onPageChange: (nextPage: number) => void;
  onPageSizeChange?: (nextSize: PageSizeOption) => void;
  pageSizeOptions?: readonly PageSizeOption[];
}

export function Pagination({
  page,
  pageSize,
  totalItems,
  onPageChange,
  onPageSizeChange,
  pageSizeOptions = ALLOWED_PAGE_SIZES,
}: PaginationProps) {
  const safeSize = pageSizeOptions.includes(Number(pageSize) as PageSizeOption)
    ? (Number(pageSize) as PageSizeOption)
    : 25;
  const total = Math.max(0, Number(totalItems) || 0);
  const totalPages = Math.max(1, Math.ceil(total / safeSize));
  const safePage = Math.min(Math.max(1, Number(page) || 1), totalPages);
  const start = total === 0 ? 0 : (safePage - 1) * safeSize + 1;
  const end = Math.min(total, safePage * safeSize);

  return (
    <div className="table-foot pagination-bar">
      <div className="pagination-summary">
        {total === 0 ? '0 records' : `Showing ${start}–${end} of ${total.toLocaleString()} records`}
      </div>
      <div className="pagination-controls">
        {onPageSizeChange && (
          <label className="pagination-size">
            <span>Rows</span>
            <select
              className="filter pagination-select"
              aria-label="Rows per page"
              value={safeSize}
              onChange={(e) => onPageSizeChange(Number(e.target.value) as PageSizeOption)}
            >
              {pageSizeOptions.map((size) => (
                <option key={size} value={size}>
                  {size}
                </option>
              ))}
            </select>
          </label>
        )}
        <div className="pagination-nav">
          <button
            type="button"
            disabled={safePage <= 1}
            onClick={() => onPageChange(safePage - 1)}
            aria-label="Previous page"
          >
            ← Prev
          </button>
          <span className="pagination-page" aria-live="polite">
            Page {safePage} of {totalPages}
          </span>
          <button
            type="button"
            disabled={safePage >= totalPages}
            onClick={() => onPageChange(safePage + 1)}
            aria-label="Next page"
          >
            Next →
          </button>
        </div>
      </div>
    </div>
  );
}

export interface ConfirmModalProps {
  isOpen: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'primary' | 'danger';
  requireText?: string;
  placeholder?: string;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmModal({
  isOpen,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  tone = 'primary',
  requireText,
  placeholder,
  onConfirm,
  onCancel,
}: ConfirmModalProps) {
  const [typed, setTyped] = useState('');
  const titleId = useId();

  useOverlayBehavior(isOpen, onCancel);

  useEffect(() => {
    if (!isOpen) {
      setTyped('');
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const canConfirm = !requireText || typed.trim() === requireText;

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canConfirm) return;
    onConfirm();
  };

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <form
        className="modal confirm-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onSubmit={handleSubmit}
      >
        <div className="modal-head">
          <h2 id={titleId}>{title}</h2>
          <button
            type="button"
            className="modal-close-btn"
            onClick={onCancel}
            aria-label="Close dialog"
          >
            ×
          </button>
        </div>
        <div className="modal-body">
          <p className="confirm-message">{message}</p>
          {requireText && (
            <label className="field confirm-input-field">
              <span>
                Type <strong>{requireText}</strong> to confirm
              </span>
              <input
                type="text"
                autoFocus
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                placeholder={placeholder || requireText}
                autoComplete="off"
              />
            </label>
          )}
        </div>
        <div className="modal-foot">
          <button type="button" className="btn" onClick={onCancel}>
            {cancelLabel}
          </button>
          <button
            type="submit"
            className={`btn ${tone === 'danger' ? 'danger-solid' : 'primary'}`}
            disabled={!canConfirm}
          >
            {confirmLabel}
          </button>
        </div>
      </form>
    </div>
  );
}

export interface EmptyStateProps {
  title?: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
}

export function EmptyState({
  title = 'No records found',
  description,
  actionLabel,
  onAction,
}: EmptyStateProps) {
  return (
    <div className="empty">
      <div className="empty-title">{title}</div>
      {description && <p className="empty-desc">{description}</p>}
      {actionLabel && onAction && (
        <button type="button" className="btn soft empty-action" onClick={onAction}>
          {actionLabel}
        </button>
      )}
    </div>
  );
}
