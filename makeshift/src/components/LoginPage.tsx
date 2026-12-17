import { useMemo, useState } from 'react';
import { DEFAULT_SETTINGS, ROLES } from '../data';
import { computeRate, parseCurrency } from '../utils';
import type { EduPulseDb, Role, SchoolSettings } from '../types';

export interface LoginPageProps {
  role: Role;
  setRole: (role: Role) => void;
  enter: (role?: Role) => void;
  back: () => void;
  db: EduPulseDb;
  settings?: SchoolSettings;
}

export default function LoginPage({ role, setRole, enter, back, db, settings }: LoginPageProps) {
  const [show, setShow] = useState(false);
  const profile = settings?.profile || DEFAULT_SETTINGS.profile;
  const schoolName = profile.schoolName || DEFAULT_SETTINGS.profile.schoolName;
  const institutionCode = profile.institutionCode || DEFAULT_SETTINGS.profile.institutionCode;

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
            <h1>Welcome to your school portal</h1>
            <p>
              Choose a demo persona to explore the experience for each member of your school
              community.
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
          <form
            className="auth-form"
            onSubmit={(e) => {
              e.preventDefault();
              enter(role);
            }}
          >
            <label className="auth-field">
              <span className="auth-field-head">Institution code</span>
              <input key={institutionCode} required defaultValue={institutionCode} />
            </label>
            <label className="auth-field">
              <span className="auth-field-head">Password</span>
              <span className="auth-pwd-wrap">
                <input required type={show ? 'text' : 'password'} defaultValue="demo-password" />
                <button
                  className="auth-pwd-toggle"
                  type="button"
                  onClick={() => setShow((prev) => !prev)}
                >
                  {show ? 'Hide' : 'Show'}
                </button>
              </span>
            </label>
            <button type="submit" className="lp-btn primary">
              Enter {role} portal
            </button>
          </form>
        </section>
      </main>
    </div>
  );
}
