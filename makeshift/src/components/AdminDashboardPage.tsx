import React, { useCallback, useEffect, useId, useState } from 'react';
import {
  createAdminSchool,
  deleteAdminSchool,
  fetchAdminOverview,
  fetchAdminSchools,
  fetchAdminUsers,
  updateAdminSchool,
  updateAdminUser,
  type AdminOverview,
  type AdminSchoolSummary,
  type AdminUserSummary,
  type AuthUserSummary,
  type BackendRole,
  type SchoolStatus,
} from '../apiClient';
import { formatCurrency, formatShortDateTime, useOverlayBehavior } from '../utils';
import ChangePasswordModal from './ChangePasswordModal';
import { Badge, ConfirmModal, EmptyState } from './UiPrimitives';
import type { ToastTone } from '../types';

type AdminTab = 'overview' | 'schools' | 'users';

export interface AdminDashboardPageProps {
  authUser: AuthUserSummary;
  onSignOut: () => void;
  onOpenPortal: () => void;
  onHome: () => void;
  showToast: (message: string, tone?: ToastTone) => void;
}

const ROLE_OPTIONS: readonly BackendRole[] = [
  'SUPER_ADMIN',
  'HEADMASTER',
  'TEACHER',
  'BURSAR',
  'STUDENT',
  'PARENT',
];

function schoolStatusBadge(status: SchoolStatus) {
  if (status === 'ACTIVE') return <Badge value="Active" tone="green" />;
  if (status === 'SUSPENDED') return <Badge value="Suspended" tone="red" />;
  return <Badge value="Pending" tone="amber" />;
}

export default function AdminDashboardPage({
  authUser,
  onSignOut,
  onOpenPortal,
  onHome,
  showToast,
}: AdminDashboardPageProps) {
  const [tab, setTab] = useState<AdminTab>('overview');
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [schools, setSchools] = useState<AdminSchoolSummary[]>([]);
  const [users, setUsers] = useState<AdminUserSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [schoolSearch, setSchoolSearch] = useState('');
  const [schoolStatusFilter, setSchoolStatusFilter] = useState('');
  const [userSearch, setUserSearch] = useState('');
  const [userRoleFilter, setUserRoleFilter] = useState('');
  const [userStatusFilter, setUserStatusFilter] = useState('');

  // Modals
  const [createSchoolOpen, setCreateSchoolOpen] = useState(false);
  const [suspendTarget, setSuspendTarget] = useState<AdminSchoolSummary | null>(null);
  const [suspendReason, setSuspendReason] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<AdminSchoolSummary | null>(null);
  const [resetUserTarget, setResetUserTarget] = useState<AdminUserSummary | null>(null);
  const [resetUserPassword, setResetUserPassword] = useState('');
  const [changePasswordOpen, setChangePasswordOpen] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  // New school form state
  const [newSchoolName, setNewSchoolName] = useState('');
  const [newCode, setNewCode] = useState('');
  const [newLocation, setNewLocation] = useState('Accra · Ghana');
  const [newPhone, setNewPhone] = useState('');
  const [newHeadmaster, setNewHeadmaster] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [creatingSchool, setCreatingSchool] = useState(false);

  const createModalTitleId = useId();
  const suspendModalTitleId = useId();
  const resetModalTitleId = useId();

  useOverlayBehavior(createSchoolOpen, () => setCreateSchoolOpen(false));
  useOverlayBehavior(Boolean(suspendTarget), () => setSuspendTarget(null));
  useOverlayBehavior(Boolean(resetUserTarget), () => setResetUserTarget(null));

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [ov, sc, us] = await Promise.all([
        fetchAdminOverview(),
        fetchAdminSchools({
          search: schoolSearch.trim() || undefined,
          status: schoolStatusFilter || undefined,
          pageSize: 100,
        }),
        fetchAdminUsers({
          search: userSearch.trim() || undefined,
          role: userRoleFilter || undefined,
          status: userStatusFilter || undefined,
          pageSize: 100,
        }),
      ]);
      setOverview(ov);
      setSchools(sc.data);
      setUsers(us.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load platform admin data.');
    } finally {
      setLoading(false);
    }
  }, [schoolSearch, schoolStatusFilter, userSearch, userRoleFilter, userStatusFilter]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleCreateSchool = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 8) {
      showToast('Administrator password must be at least 8 characters.', 'warning');
      return;
    }
    setCreatingSchool(true);
    try {
      const created = await createAdminSchool({
        schoolName: newSchoolName.trim(),
        institutionCode: newCode.trim().toLowerCase(),
        location: newLocation.trim(),
        contactPhone: newPhone.trim(),
        headmasterName: newHeadmaster.trim(),
        email: newEmail.trim().toLowerCase(),
        password: newPassword,
        status: 'ACTIVE',
      });
      setCreateSchoolOpen(false);
      setNewSchoolName('');
      setNewCode('');
      setNewPhone('');
      setNewHeadmaster('');
      setNewEmail('');
      setNewPassword('');
      showToast(`Provisioned ${created.schoolName} (${created.institutionCode}).`, 'success');
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to provision school.', 'error');
    } finally {
      setCreatingSchool(false);
    }
  };

  const handleConfirmSuspend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!suspendTarget) return;
    setBusyId(suspendTarget.id);
    try {
      await updateAdminSchool(suspendTarget.id, {
        status: 'SUSPENDED',
        suspendedReason: suspendReason.trim() || 'Suspended by platform administrator',
      });
      showToast(`Suspended ${suspendTarget.schoolName} and revoked active sessions.`, 'warning');
      setSuspendTarget(null);
      setSuspendReason('');
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to suspend school.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleReactivateSchool = async (school: AdminSchoolSummary) => {
    setBusyId(school.id);
    try {
      await updateAdminSchool(school.id, { status: 'ACTIVE', suspendedReason: null });
      showToast(`Reactivated ${school.schoolName}.`, 'success');
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to reactivate school.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteSchool = async () => {
    if (!deleteTarget) return;
    setBusyId(deleteTarget.id);
    try {
      await deleteAdminSchool(deleteTarget.id);
      showToast(`Deleted school ${deleteTarget.schoolName}.`, 'default');
      setDeleteTarget(null);
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to delete school.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleUserActive = async (user: AdminUserSummary) => {
    setBusyId(user.id);
    try {
      const updated = await updateAdminUser(user.id, { isActive: !user.isActive });
      showToast(
        updated.isActive
          ? `Reactivated ${updated.fullName}.`
          : `Deactivated ${updated.fullName} and revoked sessions.`,
        updated.isActive ? 'success' : 'warning',
      );
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update user status.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleResetUserPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetUserTarget) return;
    if (resetUserPassword.length < 8) {
      showToast('New password must be at least 8 characters.', 'warning');
      return;
    }
    setBusyId(resetUserTarget.id);
    try {
      await updateAdminUser(resetUserTarget.id, { password: resetUserPassword });
      showToast(`Reset password for ${resetUserTarget.email} and revoked active sessions.`, 'success');
      setResetUserTarget(null);
      setResetUserPassword('');
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to reset user password.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const collectedGhs = overview ? overview.finance.totalCollectedPesewas / 100 : 0;
  const billedGhs = overview ? overview.finance.totalBilledPesewas / 100 : 0;
  const collectionPct = billedGhs > 0 ? Math.round((collectedGhs / billedGhs) * 100) : 0;

  return (
    <div className="admin-shell">
      <header className="admin-topbar">
        <div className="admin-topbar-inner">
          <div className="admin-brand-group">
            <button type="button" className="admin-brand-btn" onClick={onHome}>
              <span className="lp-brand-mark">E</span>
              <div>
                <strong>EduPulse Platform Admin</strong>
                <small>Multi-Tenant Governance Console</small>
              </div>
            </button>
            <span className="admin-role-pill">SUPER ADMIN</span>
          </div>

          <div className="admin-topbar-actions">
            <span className="admin-user-email">{authUser.email}</span>
            <button
              type="button"
              className="btn"
              onClick={() => setChangePasswordOpen(true)}
            >
              Password
            </button>
            <button type="button" className="btn" onClick={onOpenPortal}>
              School Portal
            </button>
            <button type="button" className="btn primary" onClick={onSignOut}>
              Sign Out
            </button>
          </div>
        </div>
      </header>

      <main className="admin-main">
        <div className="admin-header-row">
          <div>
            <h1>Platform Administration</h1>
            <p>Monitor all registered schools, control tenant status, and govern user accounts across Ghana.</p>
          </div>
          <div className="admin-header-btns">
            <button type="button" className="btn" onClick={() => void loadAll()} disabled={loading}>
              {loading ? 'Refreshing…' : 'Refresh'}
            </button>
            <button
              type="button"
              className="btn primary"
              onClick={() => setCreateSchoolOpen(true)}
            >
              + Provision School
            </button>
          </div>
        </div>

        <nav className="admin-tabs" role="tablist" aria-label="Platform admin sections">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'overview'}
            className={`admin-tab-btn ${tab === 'overview' ? 'active' : ''}`}
            onClick={() => setTab('overview')}
          >
            Platform Overview
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'schools'}
            className={`admin-tab-btn ${tab === 'schools' ? 'active' : ''}`}
            onClick={() => setTab('schools')}
          >
            Schools ({overview?.schools.total ?? schools.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'users'}
            className={`admin-tab-btn ${tab === 'users' ? 'active' : ''}`}
            onClick={() => setTab('users')}
          >
            Platform Users ({overview?.users.total ?? users.length})
          </button>
        </nav>

        {error && (
          <div role="alert" className="badge red" style={{ padding: '12px 16px' }}>
            {error}
          </div>
        )}

        {tab === 'overview' && overview && (
          <div className="admin-stack">
            <section className="admin-kpi-grid">
              <div className="admin-kpi-card">
                <small>Registered Schools</small>
                <strong>{overview.schools.total}</strong>
                <span>
                  {overview.schools.active} active · {overview.schools.suspended} suspended
                </span>
              </div>
              <div className="admin-kpi-card">
                <small>Platform Users</small>
                <strong>{overview.users.total}</strong>
                <span>
                  {overview.users.active} active · {overview.users.verified} email-verified
                </span>
              </div>
              <div className="admin-kpi-card">
                <small>Enrolled Students</small>
                <strong>{overview.students.toLocaleString()}</strong>
                <span>{overview.teachers.toLocaleString()} teachers across all schools</span>
              </div>
              <div className="admin-kpi-card">
                <small>Platform Fee Collections</small>
                <strong>{formatCurrency(collectedGhs, 'GHS')}</strong>
                <span>
                  {collectionPct}% of {formatCurrency(billedGhs, 'GHS')} billed (
                  {overview.finance.successfulPaymentsCount} payments)
                </span>
              </div>
            </section>

            <div className="admin-two-col">
              <section className="admin-card">
                <div className="admin-card-head">
                  <h2>Recently Registered Schools</h2>
                  <button
                    type="button"
                    className="auth-inline-link"
                    onClick={() => setTab('schools')}
                  >
                    Manage all →
                  </button>
                </div>
                {overview.recentSchools.length === 0 ? (
                  <EmptyState
                    title="No tenant schools yet"
                    description="Provision a school or invite institutions to register."
                  />
                ) : (
                  <div className="admin-table-wrap">
                    <table className="table">
                      <thead>
                        <tr>
                          <th>School</th>
                          <th>Status</th>
                          <th>Students</th>
                          <th>Users</th>
                        </tr>
                      </thead>
                      <tbody>
                        {overview.recentSchools.map((s) => (
                          <tr key={s.id}>
                            <td>
                              <strong>{s.schoolName}</strong>
                              <div className="muted" style={{ fontSize: 12 }}>
                                {s.institutionCode} · {s.location}
                              </div>
                            </td>
                            <td>{schoolStatusBadge(s.status)}</td>
                            <td>{s._count.students}</td>
                            <td>{s._count.users}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>

              <section className="admin-card">
                <div className="admin-card-head">
                  <h2>Cross-School Audit Activity</h2>
                </div>
                {overview.recentAudits.length === 0 ? (
                  <EmptyState
                    title="No recent configuration audits"
                    description="School settings updates across all tenants will appear here."
                  />
                ) : (
                  <div className="admin-audit-list">
                    {overview.recentAudits.map((a) => (
                      <div key={a.id} className="admin-audit-item">
                        <div>
                          <strong>{a.school.schoolName}</strong>{' '}
                          <span className="muted">({a.school.institutionCode})</span>
                          <p style={{ margin: '4px 0 0', fontSize: 13 }}>{a.summary}</p>
                        </div>
                        <small className="muted">
                          {a.actorName} · {formatShortDateTime(a.createdAt)}
                        </small>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          </div>
        )}

        {tab === 'schools' && (
          <section className="admin-card">
            <div className="admin-filter-bar">
              <input
                type="search"
                className="input"
                placeholder="Search school name, code, location, or headmaster…"
                value={schoolSearch}
                onChange={(e) => setSchoolSearch(e.target.value)}
              />
              <select
                className="input"
                aria-label="Filter schools by status"
                value={schoolStatusFilter}
                onChange={(e) => setSchoolStatusFilter(e.target.value)}
              >
                <option value="">All statuses</option>
                <option value="ACTIVE">Active</option>
                <option value="SUSPENDED">Suspended</option>
                <option value="PENDING">Pending</option>
              </select>
            </div>

            {schools.length === 0 ? (
              <EmptyState
                title="No schools match your filter"
                description="Try clearing the search query or provision a new school workspace."
              />
            ) : (
              <div className="admin-table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Institution</th>
                      <th>Headmaster / Contact</th>
                      <th>Population</th>
                      <th>Status</th>
                      <th>Created</th>
                      <th style={{ textAlign: 'right' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {schools.map((school) => (
                      <tr key={school.id}>
                        <td>
                          <strong>{school.schoolName}</strong>
                          <div className="muted" style={{ fontSize: 12 }}>
                            <code>{school.institutionCode}</code> · {school.location}
                          </div>
                          {school.suspendedReason && (
                            <div style={{ fontSize: 11, color: '#b91c1c', marginTop: 2 }}>
                              Reason: {school.suspendedReason}
                            </div>
                          )}
                        </td>
                        <td>
                          <div>{school.headmasterName}</div>
                          <div className="muted" style={{ fontSize: 12 }}>
                            {school.contactEmail}
                          </div>
                        </td>
                        <td>
                          {school._count.students} students · {school._count.teachers} teachers ·{' '}
                          {school._count.users} users
                        </td>
                        <td>{schoolStatusBadge(school.status)}</td>
                        <td className="muted">{formatShortDateTime(school.createdAt)}</td>
                        <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                          {school.status === 'SUSPENDED' ? (
                            <button
                              type="button"
                              className="btn"
                              disabled={busyId === school.id}
                              onClick={() => void handleReactivateSchool(school)}
                            >
                              Reactivate
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="btn"
                              disabled={busyId === school.id}
                              onClick={() => {
                                setSuspendTarget(school);
                                setSuspendReason(school.suspendedReason || '');
                              }}
                            >
                              Suspend
                            </button>
                          )}{' '}
                          <button
                            type="button"
                            className="btn danger"
                            disabled={busyId === school.id}
                            onClick={() => setDeleteTarget(school)}
                          >
                            Delete
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {tab === 'users' && (
          <section className="admin-card">
            <div className="admin-filter-bar">
              <input
                type="search"
                className="input"
                placeholder="Search user name, email, or school…"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
              />
              <select
                className="input"
                aria-label="Filter users by role"
                value={userRoleFilter}
                onChange={(e) => setUserRoleFilter(e.target.value)}
              >
                <option value="">All roles</option>
                {ROLE_OPTIONS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
              <select
                className="input"
                aria-label="Filter users by status"
                value={userStatusFilter}
                onChange={(e) => setUserStatusFilter(e.target.value)}
              >
                <option value="">All statuses</option>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
            </div>

            {users.length === 0 ? (
              <EmptyState
                title="No users found"
                description="Adjust your search or role filters to view platform accounts."
              />
            ) : (
              <div className="admin-table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>User</th>
                      <th>School</th>
                      <th>Role</th>
                      <th>Status</th>
                      <th>Verified</th>
                      <th style={{ textAlign: 'right' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {users.map((u) => {
                      const isSelf = u.id === authUser.id;
                      return (
                        <tr key={u.id}>
                          <td>
                            <strong>{u.fullName}</strong>
                            <div className="muted" style={{ fontSize: 12 }}>
                              {u.email}
                            </div>
                          </td>
                          <td>
                            <div>{u.school.schoolName}</div>
                            <div className="muted" style={{ fontSize: 12 }}>
                              <code>{u.school.institutionCode}</code>
                            </div>
                          </td>
                          <td>
                            <span className="badge blue">{u.role}</span>
                          </td>
                          <td>
                            <Badge
                              value={u.isActive ? 'Active' : 'Inactive'}
                              tone={u.isActive ? 'green' : 'red'}
                            />
                          </td>
                          <td className="muted">
                            {u.emailVerifiedAt ? 'Verified' : 'Unverified'}
                          </td>
                          <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                            <button
                              type="button"
                              className="btn"
                              disabled={busyId === u.id}
                              onClick={() => {
                                setResetUserTarget(u);
                                setResetUserPassword('');
                              }}
                            >
                              Reset Password
                            </button>{' '}
                            <button
                              type="button"
                              className="btn"
                              disabled={busyId === u.id || isSelf}
                              onClick={() => void handleToggleUserActive(u)}
                            >
                              {u.isActive ? 'Deactivate' : 'Activate'}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}
      </main>

      {/* Provision School Modal */}
      {createSchoolOpen && (
        <div
          className="modal-backdrop"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setCreateSchoolOpen(false);
          }}
        >
          <form
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby={createModalTitleId}
            onSubmit={(e) => void handleCreateSchool(e)}
          >
            <div className="modal-head">
              <h2 id={createModalTitleId}>Provision New School Tenant</h2>
              <button
                type="button"
                className="modal-close-btn"
                onClick={() => setCreateSchoolOpen(false)}
                aria-label="Close"
              >
                ×
              </button>
            </div>
            <div className="modal-body" style={{ display: 'grid', gap: 12 }}>
              <div className="auth-form-grid">
                <label className="field">
                  <span>School Name</span>
                  <input
                    required
                    value={newSchoolName}
                    onChange={(e) => setNewSchoolName(e.target.value)}
                    placeholder="e.g. Cape Coast Academy"
                  />
                </label>
                <label className="field">
                  <span>Institution Code</span>
                  <input
                    required
                    value={newCode}
                    onChange={(e) => setNewCode(e.target.value)}
                    placeholder="e.g. capecoast.edupulse.gh"
                  />
                </label>
                <label className="field">
                  <span>Location</span>
                  <input
                    required
                    value={newLocation}
                    onChange={(e) => setNewLocation(e.target.value)}
                  />
                </label>
                <label className="field">
                  <span>Contact Phone</span>
                  <input
                    required
                    value={newPhone}
                    onChange={(e) => setNewPhone(e.target.value)}
                    placeholder="024 555 0199"
                  />
                </label>
                <label className="field">
                  <span>Headmaster Full Name</span>
                  <input
                    required
                    value={newHeadmaster}
                    onChange={(e) => setNewHeadmaster(e.target.value)}
                  />
                </label>
                <label className="field">
                  <span>Headmaster Email</span>
                  <input
                    required
                    type="email"
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                  />
                </label>
              </div>
              <label className="field">
                <span>Initial Headmaster Password (min 8 chars)</span>
                <input
                  required
                  minLength={8}
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                />
              </label>
            </div>
            <div className="modal-foot">
              <button type="button" className="btn" onClick={() => setCreateSchoolOpen(false)}>
                Cancel
              </button>
              <button type="submit" className="btn primary" disabled={creatingSchool}>
                {creatingSchool ? 'Provisioning…' : 'Create School'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Suspend School Modal */}
      {suspendTarget && (
        <div
          className="modal-backdrop"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setSuspendTarget(null);
          }}
        >
          <form
            className="modal confirm-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby={suspendModalTitleId}
            onSubmit={(e) => void handleConfirmSuspend(e)}
          >
            <div className="modal-head">
              <h2 id={suspendModalTitleId}>Suspend {suspendTarget.schoolName}</h2>
              <button
                type="button"
                className="modal-close-btn"
                onClick={() => setSuspendTarget(null)}
                aria-label="Close"
              >
                ×
              </button>
            </div>
            <div className="modal-body" style={{ display: 'grid', gap: 12 }}>
              <p style={{ margin: 0, fontSize: 13 }}>
                Suspending this school immediately revokes active user sessions and blocks sign-in
                for all users in <strong>{suspendTarget.institutionCode}</strong> until reactivated.
              </p>
              <label className="field">
                <span>Suspension Reason (shown to school users)</span>
                <input
                  value={suspendReason}
                  onChange={(e) => setSuspendReason(e.target.value)}
                  placeholder="e.g. Subscription renewal overdue"
                />
              </label>
            </div>
            <div className="modal-foot">
              <button type="button" className="btn" onClick={() => setSuspendTarget(null)}>
                Cancel
              </button>
              <button type="submit" className="btn danger" disabled={busyId === suspendTarget.id}>
                Suspend School
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Reset User Password Modal */}
      {resetUserTarget && (
        <div
          className="modal-backdrop"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setResetUserTarget(null);
          }}
        >
          <form
            className="modal confirm-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby={resetModalTitleId}
            onSubmit={(e) => void handleResetUserPassword(e)}
          >
            <div className="modal-head">
              <h2 id={resetModalTitleId}>Reset Password</h2>
              <button
                type="button"
                className="modal-close-btn"
                onClick={() => setResetUserTarget(null)}
                aria-label="Close"
              >
                ×
              </button>
            </div>
            <div className="modal-body" style={{ display: 'grid', gap: 12 }}>
              <p style={{ margin: 0, fontSize: 13 }}>
                Set a temporary password for <strong>{resetUserTarget.email}</strong> (
                {resetUserTarget.school.schoolName}). Existing sessions will be revoked.
              </p>
              <label className="field">
                <span>New Temporary Password (min 8 chars)</span>
                <input
                  required
                  minLength={8}
                  type="password"
                  value={resetUserPassword}
                  onChange={(e) => setResetUserPassword(e.target.value)}
                />
              </label>
            </div>
            <div className="modal-foot">
              <button type="button" className="btn" onClick={() => setResetUserTarget(null)}>
                Cancel
              </button>
              <button type="submit" className="btn primary" disabled={busyId === resetUserTarget.id}>
                Update Password
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete School Confirmation Modal */}
      <ConfirmModal
        isOpen={Boolean(deleteTarget)}
        title={`Delete ${deleteTarget?.schoolName || 'school'}?`}
        message={`This permanently removes ${deleteTarget?.schoolName} (${deleteTarget?.institutionCode}) along with all its users, students, grades, fees, and payments. This action cannot be undone.`}
        confirmLabel="Permanently Delete"
        cancelLabel="Cancel"
        tone="danger"
        onConfirm={() => void handleDeleteSchool()}
        onCancel={() => setDeleteTarget(null)}
      />

      <ChangePasswordModal
        isOpen={changePasswordOpen}
        userEmail={authUser.email}
        onClose={() => setChangePasswordOpen(false)}
        onSuccess={() => showToast('Password updated and tokens rotated.', 'success')}
      />
    </div>
  );
}
