import React, { useCallback, useEffect, useState } from 'react';
import { resolveMediaUrl, type AuthUserSummary } from '../apiClient';
import { DEFAULT_SETTINGS, NAV_BY_ROLE, ROLES } from '../data';
import { getInitials, hasSafeWhiteTextContrast, useOverlayBehavior } from '../utils';
import ChangePasswordModal from './ChangePasswordModal';
import { ConfirmModal } from './UiPrimitives';
import type { PortalPage, Role, SchoolSettings, ToastTone } from '../types';

export interface PortalShellProps {
  role: Role;
  onRoleChange: (nextRole: Role) => void;
  page: PortalPage;
  onPageChange: (nextPage: PortalPage) => void;
  onHome: () => void;
  settings?: SchoolSettings;
  hasUnsavedSettings: boolean;
  onDiscardSettings: () => void;
  authUser?: AuthUserSummary | null;
  onOpenAdmin?: () => void;
  onSignOut?: () => void;
  showToast?: (message: string, tone?: ToastTone) => void;
  children: React.ReactNode;
}

export default function PortalShell({
  role,
  onRoleChange,
  page,
  onPageChange,
  onHome,
  settings,
  hasUnsavedSettings,
  onDiscardSettings,
  authUser,
  onOpenAdmin,
  onSignOut,
  showToast,
  children,
}: PortalShellProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [passwordModalOpen, setPasswordModalOpen] = useState(false);
  const [pendingAction, setPendingAction] = useState<(() => void) | null>(null);

  const closeDrawer = useCallback(() => setDrawerOpen(false), []);
  useOverlayBehavior(drawerOpen, closeDrawer);

  // Auto-close mobile drawer when viewport widens above 700px
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const mq = window.matchMedia('(min-width: 701px)');
    const handleChange = (event: MediaQueryListEvent) => {
      if (event.matches) setDrawerOpen(false);
    };
    if (mq.matches) setDrawerOpen(false);
    if (mq.addEventListener) {
      mq.addEventListener('change', handleChange);
      return () => mq.removeEventListener('change', handleChange);
    }
    mq.addListener(handleChange);
    return () => mq.removeListener(handleChange);
  }, []);

  const profile = settings?.profile || DEFAULT_SETTINGS.profile;
  const controls = settings?.controls || DEFAULT_SETTINGS.controls;

  const schoolName = profile.schoolName || DEFAULT_SETTINGS.profile.schoolName;
  const location = profile.location || DEFAULT_SETTINGS.profile.location;
  const schoolInitial = getInitials(schoolName).slice(0, 1);

  const person =
    authUser?.fullName ||
    (role === 'Headmaster'
      ? profile.headmasterName || DEFAULT_SETTINGS.profile.headmasterName
      : role === 'Bursar'
        ? profile.bursarName || DEFAULT_SETTINGS.profile.bursarName
        : role === 'Teacher'
          ? 'Esi Addo'
          : role === 'Student'
            ? 'Ama Serwaa Mensah'
            : 'Kwame Mensah');

  const navItems = NAV_BY_ROLE[role] || NAV_BY_ROLE.Headmaster;
  const brandColor =
    typeof profile.brandColor === 'string' && hasSafeWhiteTextContrast(profile.brandColor)
      ? profile.brandColor
      : DEFAULT_SETTINGS.profile.brandColor;

  const runWithUnsavedGuard = (action: () => void) => {
    if (page === 'Settings' && hasUnsavedSettings) {
      setDrawerOpen(false);
      setPendingAction(() => action);
      return;
    }
    action();
  };

  const handleNavSelect = (nextPage: PortalPage) => {
    if (nextPage === page) {
      setDrawerOpen(false);
      return;
    }
    runWithUnsavedGuard(() => {
      onPageChange(nextPage);
      setDrawerOpen(false);
    });
  };

  const handleRoleSelect = (nextRole: Role) => {
    if (nextRole === role) return;
    runWithUnsavedGuard(() => {
      onRoleChange(nextRole);
      setDrawerOpen(false);
    });
  };

  const handleHomeClick = () => {
    runWithUnsavedGuard(() => {
      setDrawerOpen(false);
      onHome();
    });
  };

  const confirmDiscard = () => {
    const action = pendingAction;
    setPendingAction(null);
    onDiscardSettings();
    if (typeof action === 'function') action();
  };

  const portalNotice = String(controls.portalNotice || '').trim();
  const maintenanceLock = Boolean(controls.portalMaintenanceLock);

  return (
    <div
      className={`shell ${controls.compactMode ? 'compact' : ''}`}
      style={{ '--blue': brandColor } as React.CSSProperties}
    >
      <aside className={`sidebar no-print ${drawerOpen ? 'open' : ''}`} aria-label="Portal sidebar">
        <button type="button" className="brand" onClick={handleHomeClick}>
          <span className="brand-mark">E</span>
          <span>
            EduPulse
            <small>School management</small>
          </span>
        </button>

        <div className="school">
          <div className="school-logo" aria-hidden="true">
            {resolveMediaUrl(profile.logoUrl) ? (
              <img
                src={resolveMediaUrl(profile.logoUrl)!}
                alt=""
                className="school-logo-img"
              />
            ) : (
              schoolInitial
            )}
          </div>
          <div>
            <b title={schoolName}>{schoolName}</b>
            <span title={location}>{location}</span>
          </div>
        </div>

        <nav className="nav" aria-label="Workspace modules">
          {authUser?.role === 'SUPER_ADMIN' && onOpenAdmin && (
            <button
              type="button"
              onClick={() => {
                setDrawerOpen(false);
                onOpenAdmin();
              }}
            >
              <span className="nav-icon" aria-hidden="true">
                ★
              </span>
              <span className="nav-label">Platform Admin</span>
            </button>
          )}
          {navItems.map((item) => (
            <button
              key={item}
              type="button"
              className={item === page ? 'active' : ''}
              aria-current={item === page ? 'page' : undefined}
              onClick={() => handleNavSelect(item)}
            >
              <span className="nav-icon" aria-hidden="true">
                •
              </span>
              <span className="nav-label">{item}</span>
            </button>
          ))}
        </nav>

        <div className="side-bottom">
          <div className="avatar" aria-hidden="true">
            {getInitials(person)}
          </div>
          <div className="user-meta">
            <b title={person}>{person}</b>
            <span title={role}>{role}</span>
          </div>
          {authUser && (
            <button
              type="button"
              className="logout"
              title="Change password"
              aria-label="Change password"
              onClick={() => {
                setDrawerOpen(false);
                setPasswordModalOpen(true);
              }}
            >
              🔑
            </button>
          )}
        </div>
      </aside>

      {drawerOpen && (
        <div className="mobile-overlay show no-print" aria-hidden="true" onClick={closeDrawer} />
      )}

      <div className="main">
        <header className="topbar no-print">
          <div className="top-actions top-left">
            <button
              type="button"
              className="icon-btn mobile-menu"
              aria-label="Open navigation menu"
              aria-expanded={drawerOpen}
              onClick={() => setDrawerOpen((prev) => !prev)}
            >
              ☰
            </button>
            <div className="crumb" title={`${schoolName} / ${page}`}>
              {schoolName} / <b>{page}</b>
            </div>
            {maintenanceLock && (
              <span className="badge amber maintenance-pill" title="Portal maintenance lock is active">
                Maintenance Lock
              </span>
            )}
          </div>
          <div className="top-actions top-right">
            {authUser && (
              <span className="badge green" title={`Connected as ${authUser.email}`}>
                Live API
              </span>
            )}
            <button type="button" className="btn" onClick={handleHomeClick}>
              Home
            </button>
            {authUser && onSignOut ? (
              <>
                <button
                  type="button"
                  className="btn"
                  onClick={() => setPasswordModalOpen(true)}
                >
                  Password
                </button>
                <button
                  type="button"
                  className="btn"
                  onClick={() => runWithUnsavedGuard(() => onSignOut())}
                >
                  Sign out
                </button>
              </>
            ) : (
              <select
                className="role-select"
                aria-label="Switch user role"
                value={role}
                onChange={(e) => handleRoleSelect(e.target.value as Role)}
              >
                {ROLES.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            )}
            <div className="avatar sm" title={`${person} (${role})`} aria-hidden="true">
              {getInitials(person)}
            </div>
          </div>
        </header>

        <main className="content">
          {(portalNotice || maintenanceLock) && (
            <div className={`portal-banner no-print ${maintenanceLock ? 'is-lock' : ''}`}>
              <div className="portal-banner-content">
                {maintenanceLock && <span className="badge amber">Maintenance Lock</span>}
                {portalNotice ? (
                  <span>{portalNotice}</span>
                ) : (
                  <span>
                    Portal maintenance lock is active. Non-Headmaster record edits are paused.
                  </span>
                )}
              </div>
            </div>
          )}
          {children}
        </main>
      </div>

      <ConfirmModal
        isOpen={Boolean(pendingAction)}
        title="Discard unsaved settings?"
        message="You have unsaved changes on the Settings page. Leaving now will discard those edits."
        confirmLabel="Discard & leave"
        cancelLabel="Stay on Settings"
        tone="danger"
        onConfirm={confirmDiscard}
        onCancel={() => setPendingAction(null)}
      />

      <ChangePasswordModal
        isOpen={passwordModalOpen}
        userEmail={authUser?.email}
        onClose={() => setPasswordModalOpen(false)}
        onSuccess={() => showToast?.('Password updated successfully.', 'success')}
      />
    </div>
  );
}
