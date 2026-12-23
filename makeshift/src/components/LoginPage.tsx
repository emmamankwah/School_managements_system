import { useEffect, useMemo, useState } from 'react';
import type { RegisterSchoolInput } from '../apiClient';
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
  back: () => void;
  db: EduPulseDb;
  settings?: SchoolSettings;
}

type AuthMode = 'signin' | 'register';

export default function LoginPage({
  role,
  setRole,
  enter,
  onSignIn,
  onRegisterSchool,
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

  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    setInstitutionCode(defaultCode);
  }, [defaultCode]);

  useEffect(() => {
    setEmail(DEMO_EMAIL_BY_ROLE[role]);
    setErrorMessage(null);
  }, [role]);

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

  const switchMode = (nextMode: AuthMode) => {
    setMode(nextMode);
    setErrorMessage(null);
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

          {mode === 'signin' ? (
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
                    aria-selected={role === r}
                    className={`auth-persona-btn ${role === r ? 'active' : ''}`}
                    onClick={() => setRole(r)}
                  >
                    {r.split(' ')[0]}
                  </button>
                ))}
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
                  <span className="auth-field-head">Password</span>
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
                  {submitting ? 'Signing in…' : `Enter ${role} portal`}
                </button>
              </form>
            </>
          ) : (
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
                  {submitting ? 'Creating school workspace…' : 'Create school & sign in'}
                </button>
              </form>
            </>
          )}
        </section>
      </main>
    </div>
  );
}
