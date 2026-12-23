import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  Navigate,
  Outlet,
  createHashHistory,
  createRootRoute,
  createRoute,
  createRouter,
  useBlocker,
  useNavigate,
  useParams,
  useRouterState,
  type RouterHistory,
} from '@tanstack/react-router';
import {
  ApiRequestError,
  backendRoleToUiRole,
  fetchCurrentUser,
  getStoredSession,
  isAuthOtpChallenge,
  isStrictAuthRequired,
  keepSessionAlive,
  loginWithBackend,
  logoutFromBackend,
  registerSchoolWithBackend,
  subscribeAuthExpired,
  type AuthSession,
  type AuthUserSummary,
  type RegisterSchoolInput,
} from './apiClient';
import { DEFAULT_SETTINGS, NAV_BY_ROLE, PAGE_TO_SLUG, SLUG_TO_PAGE } from './data';
import { DB_QUERY_KEY, useSchoolDbQuery, type StorageErrorHandler } from './queries';
import LandingPage from './components/LandingPage';
import LoginPage, { type LoginCredentials } from './components/LoginPage';
import AdminDashboardPage from './components/AdminDashboardPage';
import AcademicsPage from './components/AcademicsPage';
import OtpRequestPage, { type OtpFlowDraft } from './components/OtpRequestPage';
import OtpVerifyPage from './components/OtpVerifyPage';
import PortalShell from './components/PortalShell';
import DashboardView from './components/DashboardView';
import RecordsView from './components/RecordsView';
import ReportsPage from './components/ReportsPage';
import SettingsPage from './components/SettingsPage';
import UsersPage from './components/UsersPage';
import { ConfirmModal, Toast } from './components/UiPrimitives';
import type {
  EduPulseDb,
  PortalPage,
  Role,
  SchoolSettings,
  ToastState,
  ToastTone,
} from './types';

type AuthActionOutcome =
  | { status: 'signed_in'; isSuperAdmin?: boolean }
  | { status: 'otp_required'; draft: OtpFlowDraft }
  | { status: 'error'; message: string };

interface AppContextValue {
  db: EduPulseDb;
  settings: SchoolSettings;
  role: Role;
  setRole: (role: Role) => void;
  authUser: AuthUserSummary | null;
  authHydrating: boolean;
  signIn: (credentials: LoginCredentials) => Promise<AuthActionOutcome>;
  completeOtpSignIn: (session: AuthSession) => Promise<void>;
  registerSchool: (input: RegisterSchoolInput) => Promise<AuthActionOutcome>;
  signOut: () => Promise<void>;
  otpDraft: OtpFlowDraft | null;
  setOtpDraft: (draft: OtpFlowDraft | null) => void;
  hasUnsavedSettings: boolean;
  setHasUnsavedSettings: (dirty: boolean) => void;
  bypassNextUnsavedBlock: () => void;
  showToast: (message: string, tone?: ToastTone) => void;
  onStorageError: StorageErrorHandler;
}

const AppContext = createContext<AppContextValue | null>(null);

function useAppContext(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useAppContext must be used inside RootLayout');
  }
  return ctx;
}

function RootLayout() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { data: db } = useSchoolDbQuery();
  const initialSession = getStoredSession();
  const [authUser, setAuthUser] = useState<AuthUserSummary | null>(initialSession?.user ?? null);
  const [authHydrating, setAuthHydrating] = useState<boolean>(Boolean(initialSession));
  const [role, setRole] = useState<Role>(
    initialSession ? backendRoleToUiRole(initialSession.user.role) : 'Headmaster',
  );
  const [hasUnsavedSettings, setHasUnsavedSettings] = useState(false);
  const [otpDraft, setOtpDraft] = useState<OtpFlowDraft | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);

  const toastTimerRef = useRef<number | null>(null);
  const bypassBlockRef = useRef(false);

  const showToast = useCallback((message: string, tone: ToastTone = 'default') => {
    if (!message) return;
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToast({ message, tone });
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 3600);
  }, []);

  const dismissToast = useCallback(() => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setToast(null);
  }, []);

  const onStorageError = useCallback<StorageErrorHandler>(
    (res) => {
      if (res.reason === 'ApiError') {
        showToast(res.message || 'Backend API request failed. Changes were reverted.', 'error');
        return;
      }
      showToast(
        res.reason === 'QuotaExceededError'
          ? 'Browser storage quota reached — changes could not be saved locally. Export a backup or trim snapshots.'
          : 'Unable to save changes locally (browser storage restricted).',
        'warning',
      );
    },
    [showToast],
  );

  // Subscribe to expired/revoked backend sessions so UI redirects cleanly to Login
  useEffect(() => {
    return subscribeAuthExpired(() => {
      setAuthUser(null);
      setAuthHydrating(false);
      void queryClient.invalidateQueries({ queryKey: DB_QUERY_KEY });
      showToast('Your session expired. Please sign in again.', 'warning');
      void navigate({ to: '/login', replace: true });
    });
  }, [queryClient, showToast, navigate]);

  // Verify existing cookie/JWT session against backend on mount and refresh live data
  useEffect(() => {
    if (!getStoredSession()) {
      setAuthHydrating(false);
      return;
    }
    let active = true;
    void fetchCurrentUser()
      .then((user) => {
        if (!active) return;
        if (user) {
          setAuthUser(user);
          setRole(backendRoleToUiRole(user.role));
          void queryClient.invalidateQueries({ queryKey: DB_QUERY_KEY });
        } else {
          setAuthUser(null);
        }
      })
      .finally(() => {
        if (active) setAuthHydrating(false);
      });
    return () => {
      active = false;
    };
  }, [queryClient]);

  // Proactively keep HttpOnly access cookie fresh every 12 minutes so <img> media & downloads never expire
  useEffect(() => {
    if (!authUser) return;
    let lastRefreshAt = Date.now();
    const REFRESH_INTERVAL_MS = 12 * 60 * 1000;

    const triggerRefresh = () => {
      lastRefreshAt = Date.now();
      void keepSessionAlive();
    };

    const timer = window.setInterval(triggerRefresh, REFRESH_INTERVAL_MS);
    const onVisibility = () => {
      if (document.visibilityState === 'visible' && Date.now() - lastRefreshAt >= REFRESH_INTERVAL_MS) {
        triggerRefresh();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [authUser]);

  const signIn = useCallback(
    async (credentials: LoginCredentials): Promise<AuthActionOutcome> => {
      try {
        const result = await loginWithBackend({
          institutionCode: credentials.institutionCode,
          email: credentials.email,
          password: credentials.password,
        });
        if (isAuthOtpChallenge(result)) {
          const draft: OtpFlowDraft = {
            institutionCode: result.institutionCode,
            email: result.email,
            purpose: result.purpose,
            delivery: result.delivery,
            expiresAt: result.expiresAt,
            resendAfterSec: result.resendAfterSec || 30,
            devOtpCode: result.devOtpCode,
            message: result.message,
          };
          setOtpDraft(draft);
          showToast(
            result.delivery === 'smtp'
              ? 'Password verified — check your email for your 6-digit OTP.'
              : 'Password verified — enter the 6-digit OTP (dev mode).',
            'success',
          );
          return { status: 'otp_required', draft };
        }
        const uiRole = backendRoleToUiRole(result.user.role);
        setAuthUser(result.user);
        setRole(uiRole);
        await queryClient.invalidateQueries({ queryKey: DB_QUERY_KEY });
        showToast(`Signed in as ${result.user.fullName} (Live API)`, 'success');
        return { status: 'signed_in', isSuperAdmin: result.user.role === 'SUPER_ADMIN' };
      } catch (err) {
        if (err instanceof ApiRequestError && err.isNetworkError && !isStrictAuthRequired()) {
          // Graceful offline demo fallback when backend server is not running (disabled in strict auth mode)
          setAuthUser(null);
          setRole(credentials.role);
          showToast('Backend API unreachable — entered offline demo mode.', 'warning');
          return { status: 'signed_in' };
        }
        return {
          status: 'error',
          message: err instanceof Error ? err.message : 'Unable to sign in.',
        };
      }
    },
    [queryClient, showToast],
  );

  const registerSchool = useCallback(
    async (input: RegisterSchoolInput): Promise<AuthActionOutcome> => {
      try {
        const result = await registerSchoolWithBackend(input);
        if (isAuthOtpChallenge(result)) {
          const draft: OtpFlowDraft = {
            institutionCode: result.institutionCode,
            email: result.email,
            purpose: result.purpose,
            delivery: result.delivery,
            expiresAt: result.expiresAt,
            resendAfterSec: result.resendAfterSec || 30,
            devOtpCode: result.devOtpCode,
            message: result.message,
          };
          setOtpDraft(draft);
          showToast(
            result.delivery === 'smtp'
              ? 'School created! Verify your email with the 6-digit OTP sent via Google SMTP.'
              : 'School created! Enter the 6-digit OTP to verify your email.',
            'success',
          );
          return { status: 'otp_required', draft };
        }
        const uiRole = backendRoleToUiRole(result.user.role);
        setAuthUser(result.user);
        setRole(uiRole);
        await queryClient.invalidateQueries({ queryKey: DB_QUERY_KEY });
        showToast(`Welcome to ${result.user.schoolName}! Workspace ready.`, 'success');
        return { status: 'signed_in' };
      } catch (err) {
        return {
          status: 'error',
          message: err instanceof Error ? err.message : 'Unable to register school.',
        };
      }
    },
    [queryClient, showToast],
  );

  const completeOtpSignIn = useCallback(
    async (session: AuthSession) => {
      const uiRole = backendRoleToUiRole(session.user.role);
      setAuthUser(session.user);
      setRole(uiRole);
      setOtpDraft(null);
      await queryClient.invalidateQueries({ queryKey: DB_QUERY_KEY });
      showToast(`Signed in via Email OTP as ${session.user.fullName}`, 'success');
    },
    [queryClient, showToast],
  );

  const signOut = useCallback(async () => {
    await logoutFromBackend();
    setAuthUser(null);
    await queryClient.invalidateQueries({ queryKey: DB_QUERY_KEY });
    showToast('Signed out.', 'default');
  }, [queryClient, showToast]);

  const bypassNextUnsavedBlock = useCallback(() => {
    bypassBlockRef.current = true;
    setHasUnsavedSettings(false);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  const settings = db?.settings || DEFAULT_SETTINGS;

  useEffect(() => {
    const school = settings?.profile?.schoolName || 'EduPulse Ghana';
    document.title = `${school} — EduPulse Ghana`;
  }, [settings?.profile?.schoolName]);

  // Block browser Back/Forward or direct hash route changes when Settings has unsaved edits
  const blocker = useBlocker({
    shouldBlockFn: ({ current, next }) => {
      if (bypassBlockRef.current) {
        bypassBlockRef.current = false;
        return false;
      }
      if (!hasUnsavedSettings) return false;
      return current.pathname !== next.pathname;
    },
    enableBeforeUnload: hasUnsavedSettings,
    withResolver: true,
  });

  const handleConfirmBlockedNavigation = () => {
    setHasUnsavedSettings(false);
    if (blocker.status === 'blocked') {
      blocker.proceed();
    }
  };

  const handleCancelBlockedNavigation = () => {
    if (blocker.status === 'blocked') {
      blocker.reset();
    }
  };

  return (
    <AppContext.Provider
      value={{
        db,
        settings,
        role,
        setRole,
        authUser,
        authHydrating,
        signIn,
        completeOtpSignIn,
        registerSchool,
        signOut,
        otpDraft,
        setOtpDraft,
        hasUnsavedSettings,
        setHasUnsavedSettings,
        bypassNextUnsavedBlock,
        showToast,
        onStorageError,
      }}
    >
      <Outlet />

      <ConfirmModal
        isOpen={blocker.status === 'blocked'}
        title="Discard unsaved settings?"
        message="You navigated away with unsaved changes on the Settings page. Leave and discard those edits?"
        confirmLabel="Discard & leave"
        cancelLabel="Stay on Settings"
        tone="danger"
        onConfirm={handleConfirmBlockedNavigation}
        onCancel={handleCancelBlockedNavigation}
      />

      {toast && <Toast message={toast.message} tone={toast.tone} onDismiss={dismissToast} />}
    </AppContext.Provider>
  );
}

function LandingRoute() {
  const { settings, role, setRole, bypassNextUnsavedBlock } = useAppContext();
  const navigate = useNavigate();

  const enterPortal = useCallback(
    (nextRole: Role = role) => {
      setRole(nextRole);
      bypassNextUnsavedBlock();
      void navigate({ to: '/portal' });
      window.scrollTo(0, 0);
    },
    [role, setRole, bypassNextUnsavedBlock, navigate],
  );

  return (
    <LandingPage
      enter={enterPortal}
      login={() => {
        void navigate({ to: '/login' });
        window.scrollTo(0, 0);
      }}
      settings={settings}
    />
  );
}

function LoginRoute() {
  const {
    db,
    settings,
    role,
    setRole,
    signIn,
    registerSchool,
    setOtpDraft,
    bypassNextUnsavedBlock,
  } = useAppContext();
  const navigate = useNavigate();

  const enterPortal = useCallback(
    (nextRole: Role = role) => {
      setRole(nextRole);
      bypassNextUnsavedBlock();
      void navigate({ to: '/portal' });
      window.scrollTo(0, 0);
    },
    [role, setRole, bypassNextUnsavedBlock, navigate],
  );

  const handleSignIn = useCallback(
    async (credentials: LoginCredentials) => {
      const outcome = await signIn(credentials);
      if (outcome.status === 'otp_required') {
        void navigate({ to: '/otp/verify' });
        window.scrollTo(0, 0);
        return null;
      }
      if (outcome.status === 'signed_in') {
        bypassNextUnsavedBlock();
        void navigate({ to: outcome.isSuperAdmin ? '/admin' : '/portal' });
        window.scrollTo(0, 0);
        return null;
      }
      return outcome.message;
    },
    [signIn, bypassNextUnsavedBlock, navigate],
  );

  const handleRegisterSchool = useCallback(
    async (input: RegisterSchoolInput) => {
      const outcome = await registerSchool(input);
      if (outcome.status === 'otp_required') {
        void navigate({ to: '/otp/verify' });
        window.scrollTo(0, 0);
        return null;
      }
      if (outcome.status === 'signed_in') {
        bypassNextUnsavedBlock();
        void navigate({ to: outcome.isSuperAdmin ? '/admin' : '/portal' });
        window.scrollTo(0, 0);
        return null;
      }
      return outcome.message;
    },
    [registerSchool, bypassNextUnsavedBlock, navigate],
  );

  const handleOpenOtp = useCallback(
    (purpose: 'LOGIN' | 'PASSWORD_RESET' = 'LOGIN') => {
      setOtpDraft({
        institutionCode: settings?.profile?.institutionCode || '',
        email: '',
        purpose,
        delivery: 'smtp',
        resendAfterSec: 0,
      });
      void navigate({ to: '/otp' });
      window.scrollTo(0, 0);
    },
    [setOtpDraft, settings?.profile?.institutionCode, navigate],
  );

  return (
    <LoginPage
      role={role}
      setRole={setRole}
      enter={enterPortal}
      onSignIn={handleSignIn}
      onRegisterSchool={handleRegisterSchool}
      onOpenOtp={handleOpenOtp}
      back={() => {
        void navigate({ to: '/' });
        window.scrollTo(0, 0);
      }}
      db={db}
      settings={settings}
    />
  );
}

function OtpRequestRoute() {
  const { settings, role, setRole, otpDraft, setOtpDraft, showToast } = useAppContext();
  const navigate = useNavigate();

  const handleOtpRequested = useCallback(
    (draft: OtpFlowDraft) => {
      setOtpDraft(draft);
      if (draft.message) {
        showToast(
          draft.delivery === 'smtp'
            ? 'Verification code sent via Google SMTP.'
            : 'Verification code generated (dev mode).',
          'success',
        );
      }
      void navigate({ to: '/otp/verify' });
      window.scrollTo(0, 0);
    },
    [setOtpDraft, showToast, navigate],
  );

  return (
    <OtpRequestPage
      role={role}
      setRole={setRole}
      settings={settings}
      initialDraft={otpDraft}
      onOtpRequested={handleOtpRequested}
      onBackHome={() => {
        void navigate({ to: '/' });
        window.scrollTo(0, 0);
      }}
      onBackToLogin={() => {
        void navigate({ to: '/login' });
        window.scrollTo(0, 0);
      }}
    />
  );
}

function OtpVerifyRoute() {
  const {
    settings,
    otpDraft,
    setOtpDraft,
    completeOtpSignIn,
    bypassNextUnsavedBlock,
    showToast,
  } = useAppContext();
  const navigate = useNavigate();

  const handleSignedIn = useCallback(
    async (session: AuthSession) => {
      await completeOtpSignIn(session);
      bypassNextUnsavedBlock();
      void navigate({ to: session.user.role === 'SUPER_ADMIN' ? '/admin' : '/portal' });
      window.scrollTo(0, 0);
    },
    [completeOtpSignIn, bypassNextUnsavedBlock, navigate],
  );

  const handlePasswordResetComplete = useCallback(
    (message: string) => {
      setOtpDraft(null);
      showToast(message || 'Password updated. Sign in with your new password.', 'success');
      void navigate({ to: '/login' });
      window.scrollTo(0, 0);
    },
    [setOtpDraft, showToast, navigate],
  );

  return (
    <OtpVerifyPage
      settings={settings}
      draft={otpDraft}
      onUpdateDraft={setOtpDraft}
      onSignedIn={handleSignedIn}
      onPasswordResetComplete={handlePasswordResetComplete}
      onChangeEmail={() => {
        void navigate({ to: '/otp' });
        window.scrollTo(0, 0);
      }}
      onBackHome={() => {
        void navigate({ to: '/' });
        window.scrollTo(0, 0);
      }}
      onBackToLogin={() => {
        void navigate({ to: '/login' });
        window.scrollTo(0, 0);
      }}
    />
  );
}

function AdminRoute() {
  const { authUser, authHydrating, signOut, bypassNextUnsavedBlock, showToast } = useAppContext();
  const navigate = useNavigate();

  const handleSignOut = useCallback(() => {
    void signOut().then(() => {
      bypassNextUnsavedBlock();
      void navigate({ to: '/login' });
    });
  }, [signOut, bypassNextUnsavedBlock, navigate]);

  if (authHydrating) {
    return (
      <div className="admin-shell" style={{ alignItems: 'center', justifyContent: 'center', padding: 48 }}>
        <p className="muted">Verifying Super-Admin session…</p>
      </div>
    );
  }

  if (!authUser) {
    return <Navigate to="/login" replace />;
  }

  if (authUser.role !== 'SUPER_ADMIN') {
    return <Navigate to="/portal" replace />;
  }

  return (
    <AdminDashboardPage
      authUser={authUser}
      onSignOut={handleSignOut}
      onOpenPortal={() => {
        void navigate({ to: '/portal' });
        window.scrollTo(0, 0);
      }}
      onHome={() => {
        void navigate({ to: '/' });
        window.scrollTo(0, 0);
      }}
      showToast={showToast}
    />
  );
}

function resolvePageFromPathname(pathname: string): PortalPage {
  const cleaned = pathname.replace(/\/+$/, '');
  if (cleaned === '/portal' || cleaned === '/portal/overview') return 'Overview';
  const match = cleaned.match(/^\/portal\/([^/]+)$/);
  if (match) {
    const mapped = SLUG_TO_PAGE[match[1].toLowerCase()];
    if (mapped) return mapped;
  }
  return 'Overview';
}

function PortalLayoutRoute() {
  const {
    settings,
    role,
    setRole,
    authUser,
    authHydrating,
    signOut,
    hasUnsavedSettings,
    bypassNextUnsavedBlock,
    showToast,
  } = useAppContext();
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const currentPage = resolvePageFromPathname(pathname);

  const navigateToPage = useCallback(
    (nextPage: PortalPage) => {
      const allowed = NAV_BY_ROLE[role] || [];
      const targetPage: PortalPage = allowed.includes(nextPage) ? nextPage : 'Overview';
      if (targetPage === 'Overview') {
        void navigate({ to: '/portal' });
      } else {
        void navigate({
          to: '/portal/$section',
          params: { section: PAGE_TO_SLUG[targetPage] },
        });
      }
    },
    [role, navigate],
  );

  const handleRoleChange = useCallback(
    (nextRole: Role) => {
      if (authUser || isStrictAuthRequired()) return;
      setRole(nextRole);
      void navigate({ to: '/portal' });
    },
    [authUser, setRole, navigate],
  );

  const handleHome = useCallback(() => {
    void navigate({ to: '/' });
    window.scrollTo(0, 0);
  }, [navigate]);

  const handleSignOut = useCallback(() => {
    void signOut().then(() => {
      bypassNextUnsavedBlock();
      void navigate({ to: '/login' });
    });
  }, [signOut, bypassNextUnsavedBlock, navigate]);

  // Enforce authentication on all /portal/* routes when VITE_REQUIRE_AUTH=true
  if (isStrictAuthRequired() && !authHydrating && !authUser) {
    return <Navigate to="/login" replace />;
  }

  return (
    <PortalShell
      role={role}
      onRoleChange={handleRoleChange}
      page={currentPage}
      onPageChange={navigateToPage}
      onHome={handleHome}
      settings={settings}
      hasUnsavedSettings={hasUnsavedSettings}
      onDiscardSettings={bypassNextUnsavedBlock}
      authUser={authUser}
      onOpenAdmin={
        authUser?.role === 'SUPER_ADMIN'
          ? () => {
              void navigate({ to: '/admin' });
              window.scrollTo(0, 0);
            }
          : undefined
      }
      onSignOut={handleSignOut}
      showToast={showToast}
    >
      <Outlet />
    </PortalShell>
  );
}

function PortalOverviewRoute() {
  const { db, settings, role } = useAppContext();
  const navigate = useNavigate();

  const go = useCallback(
    (target: PortalPage) => {
      const allowed = NAV_BY_ROLE[role] || [];
      if (!allowed.includes(target) || target === 'Overview') {
        void navigate({ to: '/portal' });
        return;
      }
      void navigate({
        to: '/portal/$section',
        params: { section: PAGE_TO_SLUG[target] },
      });
    },
    [role, navigate],
  );

  return <DashboardView go={go} role={role} db={db} settings={settings} />;
}

function PortalSectionRoute() {
  const { section } = useParams({ from: '/portal/$section' });
  const {
    db,
    settings,
    role,
    authUser,
    showToast,
    onStorageError,
    setHasUnsavedSettings,
  } = useAppContext();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const page = SLUG_TO_PAGE[section.toLowerCase()];

  if (!page || page === 'Overview') {
    return <Navigate to="/portal" replace />;
  }

  const allowed = NAV_BY_ROLE[role] || [];
  if (!allowed.includes(page)) {
    return <Navigate to="/portal" replace />;
  }

  const backToOverview = () => {
    void navigate({ to: '/portal' });
  };

  if (page === 'Academics') {
    return (
      <AcademicsPage
        role={role}
        authUser={authUser}
        db={db}
        settings={settings}
        showToast={showToast}
        onRefreshDb={async () => {
          await queryClient.invalidateQueries({ queryKey: DB_QUERY_KEY });
        }}
        onBackToOverview={backToOverview}
      />
    );
  }

  if (page === 'Reports') {
    return (
      <ReportsPage
        role={role}
        db={db}
        settings={settings}
        showToast={showToast}
        onStorageError={onStorageError}
        onBackToOverview={backToOverview}
      />
    );
  }

  if (page === 'Users') {
    return (
      <UsersPage
        role={role}
        authUser={authUser}
        showToast={showToast}
        onBackToOverview={backToOverview}
      />
    );
  }

  if (page === 'Settings') {
    return (
      <SettingsPage
        role={role}
        db={db}
        settings={settings}
        showToast={showToast}
        onStorageError={onStorageError}
        onDirtyChange={setHasUnsavedSettings}
        onBackToOverview={backToOverview}
      />
    );
  }

  return (
    <RecordsView
      role={role}
      page={page}
      db={db}
      settings={settings}
      showToast={showToast}
      onStorageError={onStorageError}
    />
  );
}

function RootNotFound() {
  return <Navigate to="/" replace />;
}

const rootRoute = createRootRoute({
  component: RootLayout,
  notFoundComponent: RootNotFound,
});

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  component: LandingRoute,
});

const loginRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/login',
  component: LoginRoute,
});

const otpRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/otp',
  component: OtpRequestRoute,
});

const otpVerifyRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/otp/verify',
  component: OtpVerifyRoute,
});

const adminRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/admin',
  component: AdminRoute,
});

const portalRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/portal',
  component: PortalLayoutRoute,
});

const portalIndexRoute = createRoute({
  getParentRoute: () => portalRoute,
  path: '/',
  component: PortalOverviewRoute,
});

const portalSectionRoute = createRoute({
  getParentRoute: () => portalRoute,
  path: '$section',
  component: PortalSectionRoute,
});

export const routeTree = rootRoute.addChildren([
  indexRoute,
  loginRoute,
  otpRoute,
  otpVerifyRoute,
  adminRoute,
  portalRoute.addChildren([portalIndexRoute, portalSectionRoute]),
]);

export function createAppRouter(history?: RouterHistory) {
  return createRouter({
    routeTree,
    history: history ?? createHashHistory(),
    defaultNotFoundComponent: RootNotFound,
  });
}

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof createAppRouter>;
  }
}
