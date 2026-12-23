import React, { useCallback, useEffect, useId, useMemo, useState } from 'react';
import {
  backendRoleToUiRole,
  createManagedUser,
  deleteManagedUser,
  fetchManagedUsers,
  updateManagedUser,
  type AuthUserSummary,
  type BackendRole,
  type ManagedUser,
} from '../apiClient';
import { formatShortDateTime, useOverlayBehavior } from '../utils';
import { Badge, ConfirmModal, EmptyState } from './UiPrimitives';
import type { Role, ToastTone } from '../types';

const BACKEND_ROLES: readonly BackendRole[] = [
  'HEADMASTER',
  'TEACHER',
  'BURSAR',
  'STUDENT',
  'PARENT',
];

const DEMO_USERS: ManagedUser[] = [
  {
    id: 'demo-headmaster',
    schoolId: 'demo-school',
    email: 'headmaster@adom.edupulse.gh',
    fullName: 'Dr. Ama Ofori',
    phone: '024 555 0101',
    role: 'HEADMASTER',
    isActive: true,
    lastLoginAt: '2026-10-14T08:15:00.000Z',
    createdAt: '2026-09-01T08:00:00.000Z',
  },
  {
    id: 'demo-teacher',
    schoolId: 'demo-school',
    email: 'teacher@adom.edupulse.gh',
    fullName: 'Esi Addo',
    phone: '024 555 0102',
    role: 'TEACHER',
    isActive: true,
    lastLoginAt: '2026-10-14T09:05:00.000Z',
    createdAt: '2026-09-01T08:00:00.000Z',
  },
  {
    id: 'demo-bursar',
    schoolId: 'demo-school',
    email: 'bursar@adom.edupulse.gh',
    fullName: 'Samuel Adjei',
    phone: '024 555 0103',
    role: 'BURSAR',
    isActive: true,
    lastLoginAt: '2026-10-13T16:40:00.000Z',
    createdAt: '2026-09-01T08:00:00.000Z',
  },
  {
    id: 'demo-student',
    schoolId: 'demo-school',
    email: 'student@adom.edupulse.gh',
    fullName: 'Ama Serwaa Mensah',
    phone: '024 555 0182',
    role: 'STUDENT',
    isActive: true,
    lastLoginAt: '2026-10-12T12:20:00.000Z',
    createdAt: '2026-09-01T08:00:00.000Z',
  },
  {
    id: 'demo-parent',
    schoolId: 'demo-school',
    email: 'parent@adom.edupulse.gh',
    fullName: 'Kwame Mensah',
    phone: '024 555 0182',
    role: 'PARENT',
    isActive: true,
    lastLoginAt: '2026-10-11T18:10:00.000Z',
    createdAt: '2026-09-01T08:00:00.000Z',
  },
];

export interface UsersPageProps {
  role: Role;
  authUser: AuthUserSummary | null;
  showToast: (message: string, tone?: ToastTone) => void;
  onBackToOverview: () => void;
}

interface UserModalProps {
  isOpen: boolean;
  editing: ManagedUser | null;
  isLive: boolean;
  onClose: () => void;
  onSaved: (user: ManagedUser, isCreate: boolean) => void;
  showToast: (message: string, tone?: ToastTone) => void;
}

function UserFormModal({
  isOpen,
  editing,
  isLive,
  onClose,
  onSaved,
  showToast,
}: UserModalProps) {
  const titleId = useId();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [roleValue, setRoleValue] = useState<BackendRole>('TEACHER');
  const [password, setPassword] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useOverlayBehavior(isOpen, onClose);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    if (editing) {
      setFullName(editing.fullName);
      setEmail(editing.email);
      setPhone(editing.phone || '');
      setRoleValue(editing.role);
      setPassword('');
      setIsActive(editing.isActive);
    } else {
      setFullName('');
      setEmail('');
      setPhone('');
      setRoleValue('TEACHER');
      setPassword('');
      setIsActive(true);
    }
  }, [isOpen, editing]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!editing && password.length < 8) {
      setError('Temporary password must be at least 8 characters.');
      return;
    }
    if (editing && password && password.length < 8) {
      setError('New password must be at least 8 characters.');
      return;
    }

    if (!isLive) {
      const localUser: ManagedUser = {
        id: editing?.id || `demo-${Date.now()}`,
        schoolId: 'demo-school',
        email: email.trim().toLowerCase(),
        fullName: fullName.trim(),
        phone: phone.trim() || null,
        role: roleValue,
        isActive,
        lastLoginAt: editing?.lastLoginAt ?? null,
        createdAt: editing?.createdAt ?? new Date().toISOString(),
      };
      onSaved(localUser, !editing);
      onClose();
      return;
    }

    setSubmitting(true);
    try {
      if (editing) {
        const updated = await updateManagedUser(editing.id, {
          fullName: fullName.trim(),
          phone: phone.trim() || null,
          role: roleValue,
          isActive,
          ...(password ? { password } : {}),
        });
        onSaved(updated, false);
        showToast(`Updated account for ${updated.fullName}.`, 'success');
      } else {
        const created = await createManagedUser({
          email: email.trim().toLowerCase(),
          fullName: fullName.trim(),
          phone: phone.trim() || undefined,
          role: roleValue,
          password,
          isActive,
        });
        onSaved(created, true);
        showToast(`Created account for ${created.fullName}.`, 'success');
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save user account.');
    } finally {
      setSubmitting(false);
    }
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
        onSubmit={(e) => void handleSubmit(e)}
      >
        <div className="modal-head">
          <h2 id={titleId}>{editing ? 'Edit User Account' : 'Add User Account'}</h2>
          <button
            type="button"
            className="modal-close-btn"
            onClick={onClose}
            aria-label="Close dialog"
          >
            ×
          </button>
        </div>
        <div className="modal-body">
          <div className="form-grid">
            <label className="field">
              <span>Full Name</span>
              <input
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g. Kwesi Appiah"
              />
            </label>
            <label className="field">
              <span>Email Address</span>
              <input
                required
                type="email"
                disabled={Boolean(editing)}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="user@school.edupulse.gh"
              />
            </label>
            <label className="field">
              <span>Role</span>
              <select
                value={roleValue}
                onChange={(e) => setRoleValue(e.target.value as BackendRole)}
              >
                {BACKEND_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {backendRoleToUiRole(r)}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Phone (Optional)</span>
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="024 555 0199"
              />
            </label>
            <label className="field full">
              <span>
                {editing ? 'Reset Password (leave blank to keep current)' : 'Temporary Password'}
              </span>
              <input
                type="password"
                required={!editing}
                minLength={editing ? undefined : 8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={editing ? 'Optional — min 8 characters' : 'Minimum 8 characters'}
              />
            </label>
            <label className="field full" style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                style={{ width: 'auto', height: 'auto' }}
              />
              <span>Account is active (unchecking revokes active sessions)</span>
            </label>
          </div>
          {error && (
            <div role="alert" className="badge red" style={{ marginTop: 12, padding: '8px 10px' }}>
              {error}
            </div>
          )}
        </div>
        <div className="modal-foot">
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn primary" disabled={submitting}>
            {submitting ? 'Saving…' : editing ? 'Save Changes' : 'Create User'}
          </button>
        </div>
      </form>
    </div>
  );
}

export default function UsersPage({
  role,
  authUser,
  showToast,
  onBackToOverview,
}: UsersPageProps) {
  const isLive = Boolean(authUser);
  const [users, setUsers] = useState<ManagedUser[]>(() => (isLive ? [] : DEMO_USERS));
  const [loading, setLoading] = useState(isLive);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<ManagedUser | null>(null);
  const [deletingUser, setDeletingUser] = useState<ManagedUser | null>(null);

  const loadUsers = useCallback(async () => {
    if (!isLive) {
      setUsers(DEMO_USERS);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await fetchManagedUsers({ pageSize: 100 });
      setUsers(res.data);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to load school accounts.', 'error');
    } finally {
      setLoading(false);
    }
  }, [isLive, showToast]);

  useEffect(() => {
    if (role !== 'Headmaster') return;
    void loadUsers();
  }, [role, loadUsers]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (roleFilter !== 'ALL' && u.role !== roleFilter) return false;
      if (statusFilter === 'ACTIVE' && !u.isActive) return false;
      if (statusFilter === 'INACTIVE' && u.isActive) return false;
      if (!q) return true;
      return (
        u.fullName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (u.phone || '').toLowerCase().includes(q)
      );
    });
  }, [users, search, roleFilter, statusFilter]);

  if (role !== 'Headmaster') {
    return (
      <div className="card">
        <EmptyState
          title="Headmaster access required"
          description="Only the Headmaster can manage portal user accounts and role assignments."
          actionLabel="Back to Overview"
          onAction={onBackToOverview}
        />
      </div>
    );
  }

  const activeCount = users.filter((u) => u.isActive).length;
  const staffCount = users.filter(
    (u) => u.role === 'HEADMASTER' || u.role === 'TEACHER' || u.role === 'BURSAR',
  ).length;

  const handleSaved = (saved: ManagedUser, isCreate: boolean) => {
    setUsers((prev) =>
      isCreate ? [saved, ...prev] : prev.map((u) => (u.id === saved.id ? saved : u)),
    );
    if (!isLive) {
      showToast(
        isCreate ? `Added demo user ${saved.fullName}.` : `Updated demo user ${saved.fullName}.`,
        'success',
      );
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deletingUser) return;
    const target = deletingUser;
    setDeletingUser(null);
    if (!isLive) {
      setUsers((prev) => prev.filter((u) => u.id !== target.id));
      showToast(`Removed demo account ${target.fullName}.`, 'default');
      return;
    }
    try {
      await deleteManagedUser(target.id);
      setUsers((prev) => prev.filter((u) => u.id !== target.id));
      showToast(`Deleted user account ${target.fullName}.`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to delete user.', 'error');
    }
  };

  return (
    <div className="users-page">
      <div className="page-head">
        <div>
          <div className="eyebrow">Access control</div>
          <h1>User Accounts &amp; Roles</h1>
          <p>Provision Headmaster, Teacher, Bursar, Student, and Parent logins for your school.</p>
        </div>
        <div className="head-actions">
          {isLive && (
            <button type="button" className="btn" onClick={() => void loadUsers()} disabled={loading}>
              Refresh
            </button>
          )}
          <button
            type="button"
            className="btn primary"
            onClick={() => {
              setEditingUser(null);
              setModalOpen(true);
            }}
          >
            + Add User
          </button>
        </div>
      </div>

      {!isLive && (
        <div className="portal-banner" role="note">
          <div className="portal-banner-content">
            <span className="badge blue">Demo Mode</span>
            <span>
              Viewing sample school accounts. Sign in via Live API to provision persistent
              PostgreSQL user credentials.
            </span>
          </div>
        </div>
      )}

      <div className="kpis">
        <div className="kpi">
          <div className="kpi-top">Total Accounts</div>
          <div className="kpi-value">{users.length}</div>
          <div className="kpi-sub">Across all 5 roles</div>
        </div>
        <div className="kpi">
          <div className="kpi-top">Active Logins</div>
          <div className="kpi-value">{activeCount}</div>
          <div className="kpi-sub">{users.length - activeCount} inactive</div>
        </div>
        <div className="kpi">
          <div className="kpi-top">Staff Accounts</div>
          <div className="kpi-value">{staffCount}</div>
          <div className="kpi-sub">Headmaster, Teachers &amp; Bursars</div>
        </div>
        <div className="kpi">
          <div className="kpi-top">Families &amp; Students</div>
          <div className="kpi-value">{users.length - staffCount}</div>
          <div className="kpi-sub">Student &amp; Guardian portals</div>
        </div>
      </div>

      <div className="card">
        <div className="toolbar">
          <input
            type="search"
            className="search"
            placeholder="Search by name, email, or phone…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <div className="toolbar-actions">
            <select
              className="filter"
              aria-label="Filter by role"
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
            >
              <option value="ALL">All Roles</option>
              {BACKEND_ROLES.map((r) => (
                <option key={r} value={r}>
                  {backendRoleToUiRole(r)}
                </option>
              ))}
            </select>
            <select
              className="filter"
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="ALL">All Statuses</option>
              <option value="ACTIVE">Active</option>
              <option value="INACTIVE">Inactive</option>
            </select>
          </div>
        </div>

        {loading ? (
          <EmptyState title="Loading accounts…" description="Fetching school user directory." />
        ) : filtered.length === 0 ? (
          <EmptyState
            title="No matching user accounts"
            description="Try adjusting your search or role filters, or create a new user account."
          />
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Role</th>
                  <th>Status</th>
                  <th>Last Sign-In</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((user) => {
                  const isSelf = authUser?.id === user.id;
                  return (
                    <tr key={user.id}>
                      <td>
                        <strong>{user.fullName}</strong>
                        {isSelf && (
                          <span className="badge blue" style={{ marginLeft: 6 }}>
                            You
                          </span>
                        )}
                      </td>
                      <td>{user.email}</td>
                      <td>
                        <Badge value={backendRoleToUiRole(user.role)} tone="blue" />
                      </td>
                      <td>
                        <Badge
                          value={user.isActive ? 'Active' : 'Inactive'}
                          tone={user.isActive ? 'green' : 'red'}
                        />
                      </td>
                      <td>{user.lastLoginAt ? formatShortDateTime(user.lastLoginAt) : 'Never'}</td>
                      <td>
                        <div className="row-actions">
                          <button
                            type="button"
                            className="btn"
                            onClick={() => {
                              setEditingUser(user);
                              setModalOpen(true);
                            }}
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            className="btn danger"
                            disabled={isSelf}
                            title={isSelf ? 'You cannot delete your own account' : 'Delete user'}
                            onClick={() => setDeletingUser(user)}
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <UserFormModal
        isOpen={modalOpen}
        editing={editingUser}
        isLive={isLive}
        onClose={() => setModalOpen(false)}
        onSaved={handleSaved}
        showToast={showToast}
      />

      <ConfirmModal
        isOpen={Boolean(deletingUser)}
        title="Delete user account?"
        message={
          deletingUser
            ? `Remove ${deletingUser.fullName} (${deletingUser.email})? They will immediately lose portal access.`
            : ''
        }
        confirmLabel="Delete user"
        cancelLabel="Cancel"
        tone="danger"
        onConfirm={() => void handleDeleteConfirm()}
        onCancel={() => setDeletingUser(null)}
      />
    </div>
  );
}
