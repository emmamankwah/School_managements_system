import { useEffect, useMemo, useState } from 'react';
import {
  requestPasswordReset,
  resetPasswordWithToken,
  type RegisterSchoolInput,
} from '../apiClient';
import { DEFAULT_SETTINGS, ROLES } from '../data';
import { computeRate, parseCurrency } from '../utils';
import type { EduPulseDb, Role, SchoolSettings } from '../types';

const DEMO_EMAIL_BY_ROLE: Record<Role, string> = {
  Headmaster: 'headmaster@adom.edupulse.gh',
  Teacher: 'teacher@adom.edupulse.gh',
  Student: 'student@adom.edupulse.gh',
  'Parent / Guardian': 'parent@adom.edupulse.gh',
  Bursar: 'bursar@adom.edupulse.gh',
};

export interface LoginCredentials {
  institutionCode: string;
  email: string;
  password: string;
  role: Role;
}

export interface LoginPageProps {
  role: Role;
  setRole: (role: Role) => void;
  enter: (role?: Role) => void;
  onSignIn?: (credentials: LoginCredentials) => Promise<string | null>;
  onRegisterSchool?: (input: RegisterSchoolInput) => Promise<string | null>;
  onOpenOtp?: (purpose?: 'LOGIN' | 'PASSWORD_RESET') => void;
  back: () => void;
  db: EduPulseDb;
  settings?: SchoolSettings;
}

type AuthMode = 'signin' | 'register' | 'forgot' | 'reset';

export default function LoginPage({
  role,
  setRole,
  enter,
  onSignIn,
  onRegisterSchool,
  onOpenOtp,
  back,
  db,
  settings,
}: LoginPageProps) {
  const [mode, setMode] = useState<AuthMode>('signin');
  const [show, setShow] = useState(false);
  const profile = settings?.profile || DEFAULT_SETTINGS.profile;
  const schoolName = profile.schoolName || DEFAULT_SETTINGS.profile.schoolName;
  const defaultCode = profile.institutionCode || DEFAULT_SETTINGS.profile.institutionCode;

  // Sign-in fields
  const [institutionCode, setInstitutionCode] = useState(defaultCode);
  const [email, setEmail] = useState(DEMO_EMAIL_BY_ROLE[role]);
  const [password, setPassword] = useState('EduPulse@2026');

  // Register-school fields
  const [regSchoolName, setRegSchoolName] = useState('');
  const [regInstitutionCode, setRegInstitutionCode] = useState('');
  const [regLocation, setRegLocation] = useState('Accra · Ghana');
  const [regPhone, setRegPhone] = useState('');
  const [regHeadmasterName, setRegHeadmasterName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');

  // Password recovery fields
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [devResetToken, setDevResetToken] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [isSuperAdminQuickFill, setIsSuperAdminQuickFill] = useState(false);

  useEffect(() => {
    if (!isSuperAdminQuickFill) {
      setInstitutionCode(defaultCode);
    }
  }, [defaultCode, isSuperAdminQuickFill]);

  useEffect(() => {
    if (!isSuperAdminQuickFill) {
      setEmail(DEMO_EMAIL_BY_ROLE[role]);
    }
    setErrorMessage(null);
  }, [role, isSuperAdminQuickFill]);

  const stats = useMemo(() => {
    const students = Array.isArray(db?.students) ? db.students : [];
    const attendance = Array.isArray(db?.attendance) ? db.attendance : [];
    const fees = Array.isArray(db?.fees) ? db.fees : [];

    const presentCount = attendance.filter((a) => /^present$/i.test(String(a?.status || ''))).length;
    const attendanceRate = attendance.length ? computeRate(presentCount, attendance.length) : 94.6;

    let expected = 0;
    let collected = 0;
    for (const f of fees) {
      expected += parseCurrency(f?.amount);
      collected += parseCurrency(f?.paid);
    }
    const feeRate = expected > 0 ? computeRate(collected, expected) : 71.8;

    return {
      studentCount: students.length.toLocaleString(),
      attendanceRate: `${attendanceRate}%`,
      feeRate: `${feeRate}%`,
    };
  }, [db]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    if (!onSignIn) {
      enter(role);
      return;
    }
    setSubmitting(true);
    try {
      const error = await onSignIn({
        institutionCode: institutionCode.trim(),
        email: email.trim(),
        password,
        role,
      });
      if (error) {
        setErrorMessage(error);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    if (!onRegisterSchool) {
      setErrorMessage('School registration requires a live backend connection.');
      return;
    }
    if (regPassword.length < 8) {
      setErrorMessage('Password must be at least 8 characters long.');
      return;
    }
    setSubmitting(true);
    try {
      const error = await onRegisterSchool({
        schoolName: regSchoolName.trim(),
        institutionCode: regInstitutionCode.trim().toLowerCase(),
        location: regLocation.trim(),
        contactPhone: regPhone.trim(),
        headmasterName: regHeadmasterName.trim(),
        email: regEmail.trim().toLowerCase(),
        password: regPassword,
      });
      if (error) {
        setErrorMessage(error);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);
    setDevResetToken(null);
    setSubmitting(true);
    try {
      const res = await requestPasswordReset({
        institutionCode: institutionCode.trim(),
        email: email.trim(),
      });
      setSuccessMessage(res.message);
      if (res.devResetToken) {
        setDevResetToken(res.devResetToken);
        setResetToken(res.devResetToken);
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to request password reset right now.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);
    if (newPassword.length < 8) {
      setErrorMessage('New password must be at least 8 characters long.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setErrorMessage('New passwords do not match.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await resetPasswordWithToken({
        token: resetToken.trim(),
        newPassword,
      });
      setPassword(newPassword);
      setResetToken('');
      setNewPassword('');
      setConfirmNewPassword('');
      setDevResetToken(null);
      setMode('signin');
      setSuccessMessage(res.message);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to reset password.');
    } finally {
      setSubmitting(false);
    }
  };

  const switchMode = (nextMode: AuthMode) => {
    setMode(nextMode);
    setErrorMessage(null);
    setSuccessMessage(null);
  };

  return (
    <div className="auth-page">
      <nav className="lp-nav">
        <div className="lp-nav-inner">
          <button type="button" className="lp-btn secondary" onClick={back}>
            ← Home
          </button>
          <div className="lp-brand">
            <span className="lp-brand-mark">E</span>
            <b>EduPulse</b>
          </div>
        </div>
      </nav>
      <main className="auth-main">
        <section className="auth-left">
          <div>
            <span className="lp-eyebrow">Secure school workspace</span>
            <h1>
              {mode === 'signin'
                ? 'Welcome to your school portal'
                : 'Onboard your school in minutes'}
            </h1>
            <p>
              {mode === 'signin'
                ? 'Sign in with your school credentials to connect to the live Next.js + PostgreSQL backend, or pick a demo persona to explore the workspace.'
                : 'Register your Ghanaian school to provision an isolated multi-tenant workspace and Headmaster administrator account immediately.'}
            </p>
          </div>
          <div className="auth-bento">
            <div className="auth-bento-card">
              <small>Students</small>
              <strong>{stats.studentCount}</strong>
              <span>Active enrolments</span>
            </div>
            <div className="auth-bento-card">
              <small>Attendance</small>
              <strong>{stats.attendanceRate}</strong>
              <span>Current term</span>
            </div>
            <div className="auth-bento-card">
              <small>Fees</small>
              <strong>{stats.feeRate}</strong>
              <span>Collected</span>
            </div>
          </div>
        </section>
        <section className="auth-card">
          {(mode === 'signin' || mode === 'register') && (
            <div className="auth-mode-tabs" role="tablist" aria-label="Authentication mode">
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'signin'}
                className={`auth-mode-btn ${mode === 'signin' ? 'active' : ''}`}
                onClick={() => switchMode('signin')}
              >
                Sign in
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'register'}
                className={`auth-mode-btn ${mode === 'register' ? 'active' : ''}`}
                onClick={() => switchMode('register')}
              >
                Register school
              </button>
            </div>
          )}

          {mode === 'signin' && (
            <>
              <div>
                <span className="lp-eyebrow">Universal portal login</span>
                <h2>Sign in to {schoolName}</h2>
              </div>
              <div className="auth-persona-grid" role="tablist" aria-label="Select demo persona">
                {ROLES.map((r) => (
                  <button
                    key={r}
                    type="button"
                    role="tab"
                    aria-selected={!isSuperAdminQuickFill && role === r}
                    className={`auth-persona-btn ${!isSuperAdminQuickFill && role === r ? 'active' : ''}`}
                    onClick={() => {
                      setIsSuperAdminQuickFill(false);
                      setInstitutionCode(defaultCode);
                      setEmail(DEMO_EMAIL_BY_ROLE[r]);
                      setRole(r);
                    }}
                  >
                    {r.split(' ')[0]}
                  </button>
                ))}
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: -10 }}>
                <button
                  type="button"
                  className="auth-inline-link"
                  onClick={() => {
                    setIsSuperAdminQuickFill(true);
                    setInstitutionCode('platform.edupulse.gh');
                    setEmail('superadmin@edupulse.gh');
                    setPassword('EduPulse@2026');
                    setErrorMessage(null);
                  }}
                >
                  {isSuperAdminQuickFill
                    ? 'Platform Super-Admin selected ✓'
                    : 'Sign in as Platform Super-Admin →'}
                </button>
              </div>
              <form className="auth-form" onSubmit={(e) => void handleSubmit(e)}>
                <label className="auth-field">
                  <span className="auth-field-head">Institution code</span>
                  <input
                    required
                    value={institutionCode}
                    onChange={(e) => setInstitutionCode(e.target.value)}
                  />
                </label>
                <label className="auth-field">
                  <span className="auth-field-head">Email address</span>
                  <input
                    required
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </label>
                <label className="auth-field">
                  <span className="auth-field-head">
                    <span>Password</span>
                    <button
                      type="button"
                      className="auth-inline-link"
                      onClick={() => switchMode('forgot')}
                    >
                      Forgot password?
                    </button>
                  </span>
                  <span className="auth-pwd-wrap">
                    <input
                      required
                      type={show ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                    />
                    <button
                      className="auth-pwd-toggle"
                      type="button"
                      onClick={() => setShow((prev) => !prev)}
                    >
                      {show ? 'Hide' : 'Show'}
                    </button>
                  </span>
                </label>
                {successMessage && (
                  <div
                    role="status"
                    className="badge green"
                    style={{ justifyContent: 'center', padding: '8px 10px' }}
                  >
                    {successMessage}
                  </div>
                )}
                {errorMessage && (
                  <div
                    role="alert"
                    className="badge red"
                    style={{ justifyContent: 'center', padding: '8px 10px' }}
                  >
                    {errorMessage}
                  </div>
                )}
                <button type="submit" className="lp-btn primary" disabled={submitting}>
                  {submitting ? 'Verifying credentials…' : `Continue to 2FA (${role})`}
                </button>
                {onOpenOtp && (
                  <>
                    <div className="auth-divider">or passwordless</div>
                    <button
                      type="button"
                      className="lp-btn secondary"
                      onClick={() => onOpenOtp('LOGIN')}
                    >
                      Sign in with Email OTP (6-digit code)
                    </button>
                  </>
                )}
              </form>
            </>
          )}

          {mode === 'register' && (
            <>
              <div>
                <span className="lp-eyebrow">New institution onboarding</span>
                <h2>Register your school</h2>
              </div>
              <form className="auth-form" onSubmit={(e) => void handleRegisterSubmit(e)}>
                <div className="auth-form-grid">
                  <label className="auth-field">
                    <span className="auth-field-head">School name</span>
                    <input
                      required
                      placeholder="e.g. Ridgeway Academy"
                      value={regSchoolName}
                      onChange={(e) => setRegSchoolName(e.target.value)}
                    />
                  </label>
                  <label className="auth-field">
                    <span className="auth-field-head">Institution code</span>
                    <input
                      required
                      placeholder="e.g. ridgeway.edupulse.gh"
                      value={regInstitutionCode}
                      onChange={(e) => setRegInstitutionCode(e.target.value)}
                    />
                  </label>
                  <label className="auth-field">
                    <span className="auth-field-head">Location</span>
                    <input
                      required
                      placeholder="Accra · Ghana"
                      value={regLocation}
                      onChange={(e) => setRegLocation(e.target.value)}
                    />
                  </label>
                  <label className="auth-field">
                    <span className="auth-field-head">Contact phone</span>
                    <input
                      required
                      placeholder="024 555 0100"
                      value={regPhone}
                      onChange={(e) => setRegPhone(e.target.value)}
                    />
                  </label>
                  <label className="auth-field">
                    <span className="auth-field-head">Headmaster name</span>
                    <input
                      required
                      placeholder="Dr. Kwabena Boateng"
                      value={regHeadmasterName}
                      onChange={(e) => setRegHeadmasterName(e.target.value)}
                    />
                  </label>
                  <label className="auth-field">
                    <span className="auth-field-head">Administrator email</span>
                    <input
                      required
                      type="email"
                      placeholder="headmaster@ridgeway.gh"
                      value={regEmail}
                      onChange={(e) => setRegEmail(e.target.value)}
                    />
                  </label>
                </div>
                <label className="auth-field">
                  <span className="auth-field-head">Administrator password (min 8 chars)</span>
                  <span className="auth-pwd-wrap">
                    <input
                      required
                      minLength={8}
                      type={show ? 'text' : 'password'}
                      placeholder="Create a strong password"
                      value={regPassword}
                      onChange={(e) => setRegPassword(e.target.value)}
                    />
                    <button
                      className="auth-pwd-toggle"
                      type="button"
                      onClick={() => setShow((prev) => !prev)}
                    >
                      {show ? 'Hide' : 'Show'}
                    </button>
                  </span>
                </label>
                {errorMessage && (
                  <div
                    role="alert"
                    className="badge red"
                    style={{ justifyContent: 'center', padding: '8px 10px' }}
                  >
                    {errorMessage}
                  </div>
                )}
                <button type="submit" className="lp-btn primary" disabled={submitting}>
                  {submitting ? 'Creating school workspace…' : 'Create school & verify email'}
                </button>
              </form>
            </>
          )}

          {mode === 'forgot' && (
            <>
              <div>
                <span className="lp-eyebrow">Account recovery</span>
                <h2>Reset your password</h2>
              </div>
              <form className="auth-form" onSubmit={(e) => void handleForgotSubmit(e)}>
                <label className="auth-field">
                  <span className="auth-field-head">Institution code</span>
                  <input
                    required
                    value={institutionCode}
                    onChange={(e) => setInstitutionCode(e.target.value)}
                  />
                </label>
                <label className="auth-field">
                  <span className="auth-field-head">Account email</span>
                  <input
                    required
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </label>
                {successMessage && (
                  <div className="auth-status" role="status">
                    <span>{successMessage}</span>
                    {devResetToken && (
                      <small style={{ wordBreak: 'break-all' }}>
                        Dev reset token: <code>{devResetToken}</code>
                      </small>
                    )}
                  </div>
                )}
                {errorMessage && (
                  <div
                    role="alert"
                    className="badge red"
                    style={{ justifyContent: 'center', padding: '8px 10px' }}
                  >
                    {errorMessage}
                  </div>
                )}
                <button type="submit" className="lp-btn primary" disabled={submitting}>
                  {submitting ? 'Requesting token…' : 'Request reset token'}
                </button>
                <div className="auth-footer-box">
                  <button
                    type="button"
                    className="auth-inline-link"
                    onClick={() => switchMode('reset')}
                  >
                    I already have a reset token →
                  </button>
                  {onOpenOtp && (
                    <button
                      type="button"
                      className="auth-inline-link"
                      onClick={() => onOpenOtp('PASSWORD_RESET')}
                    >
                      Reset via Email OTP
                    </button>
                  )}
                  <button
                    type="button"
                    className="auth-inline-link"
                    onClick={() => switchMode('signin')}
                  >
                    ← Back to sign in
                  </button>
                </div>
              </form>
            </>
          )}

          {mode === 'reset' && (
            <>
              <div>
                <span className="lp-eyebrow">Complete recovery</span>
                <h2>Set a new password</h2>
              </div>
              <form className="auth-form" onSubmit={(e) => void handleResetSubmit(e)}>
                <label className="auth-field">
                  <span className="auth-field-head">Reset token</span>
                  <input
                    required
                    placeholder="Paste your 64-character reset token"
                    value={resetToken}
                    onChange={(e) => setResetToken(e.target.value)}
                  />
                </label>
                <label className="auth-field">
                  <span className="auth-field-head">New password (min 8 chars)</span>
                  <input
                    required
                    minLength={8}
                    type={show ? 'text' : 'password'}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                  />
                </label>
                <label className="auth-field">
                  <span className="auth-field-head">Confirm new password</span>
                  <input
                    required
                    minLength={8}
                    type={show ? 'text' : 'password'}
                    value={confirmNewPassword}
                    onChange={(e) => setConfirmNewPassword(e.target.value)}
                  />
                </label>
                {errorMessage && (
                  <div
                    role="alert"
                    className="badge red"
                    style={{ justifyContent: 'center', padding: '8px 10px' }}
                  >
                    {errorMessage}
                  </div>
                )}
                <button type="submit" className="lp-btn primary" disabled={submitting}>
                  {submitting ? 'Updating password…' : 'Update password'}
                </button>
                <div className="auth-footer-box">
                  <button
                    type="button"
                    className="auth-inline-link"
                    onClick={() => switchMode('forgot')}
                  >
                    ← Request a new token
                  </button>
                  <button
                    type="button"
                    className="auth-inline-link"
                    onClick={() => switchMode('signin')}
                  >
                    Back to sign in
                  </button>
                </div>
              </form>
            </>
          )}
        </section>
      </main>
    </div>
  );
}
