import { useEffect, useState } from 'react';
import {
  requestEmailOtp,
  type OtpPurpose,
  type RequestOtpResponse,
} from '../apiClient';
import { DEFAULT_SETTINGS, ROLES } from '../data';
import type { Role, SchoolSettings } from '../types';

const DEMO_EMAIL_BY_ROLE: Record<Role, string> = {
  Headmaster: 'headmaster@adom.edupulse.gh',
  Teacher: 'teacher@adom.edupulse.gh',
  Student: 'student@adom.edupulse.gh',
  'Parent / Guardian': 'parent@adom.edupulse.gh',
  Bursar: 'bursar@adom.edupulse.gh',
};

export interface OtpFlowDraft {
  institutionCode: string;
  email: string;
  purpose: OtpPurpose;
  delivery: 'smtp' | 'dev-fallback';
  expiresAt?: string;
  resendAfterSec: number;
  devOtpCode?: string;
  message?: string;
}

export interface OtpRequestPageProps {
  role: Role;
  setRole: (role: Role) => void;
  settings?: SchoolSettings;
  initialDraft?: Partial<OtpFlowDraft> | null;
  onOtpRequested: (draft: OtpFlowDraft) => void;
  onBackHome: () => void;
  onBackToLogin: () => void;
}

export default function OtpRequestPage({
  role,
  setRole,
  settings,
  initialDraft,
  onOtpRequested,
  onBackHome,
  onBackToLogin,
}: OtpRequestPageProps) {
  const profile = settings?.profile || DEFAULT_SETTINGS.profile;
  const schoolName = profile.schoolName || DEFAULT_SETTINGS.profile.schoolName;
  const defaultCode = profile.institutionCode || DEFAULT_SETTINGS.profile.institutionCode;

  const [purpose, setPurpose] = useState<OtpPurpose>(initialDraft?.purpose ?? 'LOGIN');
  const [institutionCode, setInstitutionCode] = useState(
    initialDraft?.institutionCode || defaultCode,
  );
  const [email, setEmail] = useState(initialDraft?.email || DEMO_EMAIL_BY_ROLE[role]);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!initialDraft?.institutionCode) {
      setInstitutionCode(defaultCode);
    }
  }, [defaultCode, initialDraft?.institutionCode]);

  const handleSelectPersona = (nextRole: Role) => {
    setRole(nextRole);
    setEmail(DEMO_EMAIL_BY_ROLE[nextRole]);
    setErrorMessage(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSubmitting(true);
    try {
      const res: RequestOtpResponse = await requestEmailOtp({
        institutionCode: institutionCode.trim(),
        email: email.trim(),
        purpose,
      });

      onOtpRequested({
        institutionCode: institutionCode.trim(),
        email: email.trim(),
        purpose: res.purpose ?? purpose,
        delivery: res.delivery,
        expiresAt: res.expiresAt,
        resendAfterSec: res.resendAfterSec || 30,
        devOtpCode: res.devOtpCode,
        message: res.message,
      });
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to send verification code right now.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="auth-page">
      <nav className="lp-nav">
        <div className="lp-nav-inner">
          <button type="button" className="lp-btn secondary" onClick={onBackHome}>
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
            <span className="lp-eyebrow">Google SMTP Email OTP</span>
            <h1>
              {purpose === 'PASSWORD_RESET'
                ? 'Verify your identity to reset your password'
                : 'Passwordless 6-digit email sign-in'}
            </h1>
            <p>
              We send a single-use, 6-digit verification code directly to your registered school
              email via Google SMTP. Codes expire in 10 minutes and are stored hashed on the server.
            </p>
          </div>
          <div className="auth-bento">
            <div className="auth-bento-card">
              <small>Transport</small>
              <strong>SMTP</strong>
              <span>Google TLS</span>
            </div>
            <div className="auth-bento-card">
              <small>Code TTL</small>
              <strong>10m</strong>
              <span>Single-use OTP</span>
            </div>
            <div className="auth-bento-card">
              <small>Session</small>
              <strong>Cookie</strong>
              <span>HttpOnly JWT</span>
            </div>
          </div>
        </section>

        <section className="auth-card">
          <div className="auth-mode-tabs" role="tablist" aria-label="OTP purpose">
            <button
              type="button"
              role="tab"
              aria-selected={purpose === 'LOGIN'}
              className={`auth-mode-btn ${purpose === 'LOGIN' ? 'active' : ''}`}
              onClick={() => {
                setPurpose('LOGIN');
                setErrorMessage(null);
              }}
            >
              Sign-in OTP
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={purpose === 'PASSWORD_RESET'}
              className={`auth-mode-btn ${purpose === 'PASSWORD_RESET' ? 'active' : ''}`}
              onClick={() => {
                setPurpose('PASSWORD_RESET');
                setErrorMessage(null);
              }}
            >
              Password reset OTP
            </button>
          </div>

          <div>
            <span className="lp-eyebrow">Step 1 of 2 · Request verification code</span>
            <h2>
              {purpose === 'PASSWORD_RESET'
                ? `Recover ${schoolName} account`
                : `Email OTP for ${schoolName}`}
            </h2>
          </div>

          <div className="auth-persona-grid" role="tablist" aria-label="Quick-fill demo account">
            {ROLES.map((r) => (
              <button
                key={r}
                type="button"
                role="tab"
                aria-selected={role === r}
                className={`auth-persona-btn ${role === r ? 'active' : ''}`}
                onClick={() => handleSelectPersona(r)}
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
                placeholder="e.g. adom.edupulse.gh"
              />
            </label>

            <label className="auth-field">
              <span className="auth-field-head">Registered email address</span>
              <input
                required
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@school.edupulse.gh"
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
              {submitting ? 'Sending 6-digit code…' : 'Send verification code'}
            </button>

            <div className="auth-footer-box">
              <button type="button" className="auth-inline-link" onClick={onBackToLogin}>
                ← Sign in with password instead
              </button>
              <button
                type="button"
                className="auth-inline-link"
                onClick={() =>
                  onOtpRequested({
                    institutionCode: institutionCode.trim(),
                    email: email.trim(),
                    purpose,
                    delivery: 'smtp',
                    resendAfterSec: 0,
                  })
                }
              >
                I already have a code →
              </button>
            </div>
          </form>
        </section>
      </main>
    </div>
  );
}
