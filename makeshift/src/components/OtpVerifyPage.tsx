import { useEffect, useRef, useState } from 'react';
import {
  requestEmailOtp,
  resetPasswordWithToken,
  verifyEmailOtp,
  type AuthSession,
  type OtpPurpose,
} from '../apiClient';
import { DEFAULT_SETTINGS } from '../data';
import type { SchoolSettings } from '../types';
import type { OtpFlowDraft } from './OtpRequestPage';

export interface OtpVerifyPageProps {
  settings?: SchoolSettings;
  draft: OtpFlowDraft | null;
  onUpdateDraft: (next: OtpFlowDraft) => void;
  onSignedIn: (session: AuthSession) => Promise<void>;
  onPasswordResetComplete: (message: string) => void;
  onChangeEmail: () => void;
  onBackHome: () => void;
  onBackToLogin: () => void;
}

const CODE_LENGTH = 6;

function formatSeconds(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export default function OtpVerifyPage({
  settings,
  draft,
  onUpdateDraft,
  onSignedIn,
  onPasswordResetComplete,
  onChangeEmail,
  onBackHome,
  onBackToLogin,
}: OtpVerifyPageProps) {
  const profile = settings?.profile || DEFAULT_SETTINGS.profile;
  const schoolName = profile.schoolName || DEFAULT_SETTINGS.profile.schoolName;
  const defaultCode = profile.institutionCode || DEFAULT_SETTINGS.profile.institutionCode;

  const [institutionCode, setInstitutionCode] = useState(draft?.institutionCode || defaultCode);
  const [email, setEmail] = useState(draft?.email || '');
  const [purpose, setPurpose] = useState<OtpPurpose>(draft?.purpose ?? 'LOGIN');
  const [digits, setDigits] = useState<string[]>(() => Array(CODE_LENGTH).fill(''));
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(draft?.message ?? null);

  // Post-OTP password reset phase (when purpose === 'PASSWORD_RESET')
  const [verifiedResetToken, setVerifiedResetToken] = useState<string | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [resendCooldown, setResendCooldown] = useState<number>(draft?.resendAfterSec ?? 0);
  const [remainingSeconds, setRemainingSeconds] = useState<number>(() => {
    if (!draft?.expiresAt) return 600;
    const diff = Math.floor((new Date(draft.expiresAt).getTime() - Date.now()) / 1000);
    return Math.max(0, diff);
  });

  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);

  useEffect(() => {
    if (draft?.institutionCode) setInstitutionCode(draft.institutionCode);
    if (draft?.email) setEmail(draft.email);
    if (draft?.purpose) setPurpose(draft.purpose);
    if (draft?.message) setStatusMessage(draft.message);
    if (draft?.expiresAt) {
      const diff = Math.floor((new Date(draft.expiresAt).getTime() - Date.now()) / 1000);
      setRemainingSeconds(Math.max(0, diff));
    }
    if (typeof draft?.resendAfterSec === 'number') {
      setResendCooldown(draft.resendAfterSec);
    }
  }, [draft]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setResendCooldown((prev) => (prev > 0 ? prev - 1 : 0));
      setRemainingSeconds((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const code = digits.join('');

  const handleDigitChange = (index: number, rawValue: string) => {
    const clean = rawValue.replace(/\D/g, '');
    if (!clean) {
      setDigits((prev) => prev.map((d, i) => (i === index ? '' : d)));
      return;
    }

    if (clean.length > 1) {
      const pasted = clean.slice(0, CODE_LENGTH).split('');
      setDigits((prev) =>
        prev.map((d, i) => (i >= index && i - index < pasted.length ? pasted[i - index] : d)),
      );
      const nextIndex = Math.min(CODE_LENGTH - 1, index + pasted.length);
      inputRefs.current[nextIndex]?.focus();
      return;
    }

    setDigits((prev) => prev.map((d, i) => (i === index ? clean : d)));
    if (index < CODE_LENGTH - 1) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handleDigitKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace') {
      if (digits[index]) {
        setDigits((prev) => prev.map((d, i) => (i === index ? '' : d)));
      } else if (index > 0) {
        inputRefs.current[index - 1]?.focus();
        setDigits((prev) => prev.map((d, i) => (i === index - 1 ? '' : d)));
      }
      e.preventDefault();
    } else if (e.key === 'ArrowLeft' && index > 0) {
      inputRefs.current[index - 1]?.focus();
      e.preventDefault();
    } else if (e.key === 'ArrowRight' && index < CODE_LENGTH - 1) {
      inputRefs.current[index + 1]?.focus();
      e.preventDefault();
    }
  };

  const handlePasteCode = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, CODE_LENGTH);
    if (!pasted) return;
    e.preventDefault();
    const nextDigits = Array.from({ length: CODE_LENGTH }, (_, i) => pasted[i] || '');
    setDigits(nextDigits);
    const focusIdx = Math.min(CODE_LENGTH - 1, Math.max(0, pasted.length - 1));
    inputRefs.current[focusIdx]?.focus();
  };

  const fillDevCode = () => {
    if (!draft?.devOtpCode) return;
    const clean = draft.devOtpCode.replace(/\D/g, '').slice(0, CODE_LENGTH);
    setDigits(Array.from({ length: CODE_LENGTH }, (_, i) => clean[i] || ''));
    setErrorMessage(null);
  };

  const handleResend = async () => {
    if (!institutionCode.trim() || !email.trim()) {
      setErrorMessage('Enter your institution code and email address before resending.');
      return;
    }
    setErrorMessage(null);
    setResending(true);
    try {
      const res = await requestEmailOtp({
        institutionCode: institutionCode.trim(),
        email: email.trim(),
        purpose,
      });
      onUpdateDraft({
        institutionCode: institutionCode.trim(),
        email: email.trim(),
        purpose: res.purpose ?? purpose,
        delivery: res.delivery,
        expiresAt: res.expiresAt,
        resendAfterSec: res.resendAfterSec || 30,
        devOtpCode: res.devOtpCode,
        message: res.message,
      });
      setDigits(Array(CODE_LENGTH).fill(''));
      setStatusMessage('A fresh 6-digit verification code has been sent.');
      inputRefs.current[0]?.focus();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to resend verification code.');
    } finally {
      setResending(false);
    }
  };

  const handleVerifySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    if (!email.trim() || !institutionCode.trim()) {
      setErrorMessage('Institution code and email address are required.');
      return;
    }
    if (code.length !== CODE_LENGTH) {
      setErrorMessage('Please enter all 6 digits of your verification code.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await verifyEmailOtp({
        institutionCode: institutionCode.trim(),
        email: email.trim(),
        code,
        purpose,
      });

      if (purpose === 'PASSWORD_RESET' && res.resetToken) {
        setVerifiedResetToken(res.resetToken);
        setStatusMessage(res.message || 'Code verified! Choose a new password below.');
        return;
      }

      if (res.user && res.accessToken && res.refreshToken) {
        await onSignedIn({
          accessToken: res.accessToken,
          refreshToken: res.refreshToken,
          user: res.user,
        });
        return;
      }

      setErrorMessage('Verification succeeded but session payload was incomplete.');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Invalid or expired verification code.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCompletePasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    if (!verifiedResetToken) return;
    if (newPassword.length < 8) {
      setErrorMessage('New password must be at least 8 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMessage('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await resetPasswordWithToken({
        token: verifiedResetToken,
        newPassword,
      });
      onPasswordResetComplete(res.message);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to reset password.');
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
            <span className="lp-eyebrow">
              {purpose === 'EMAIL_VERIFICATION'
                ? 'Email Verification'
                : purpose === 'PASSWORD_RESET'
                  ? 'Password Recovery'
                  : 'Two-Factor Verification'}
            </span>
            <h1>
              {verifiedResetToken
                ? 'Choose your new portal password'
                : purpose === 'EMAIL_VERIFICATION'
                  ? 'Verify your email to activate your workspace'
                  : 'Check your inbox for the 6-digit code'}
            </h1>
            <p>
              {verifiedResetToken
                ? 'Your email OTP has been confirmed. Set a strong password (at least 8 characters) to complete account recovery.'
                : `Enter the 6-digit OTP delivered to ${email || 'your registered email'} via Google SMTP to continue to ${schoolName}.`}
            </p>
          </div>

          <div className="auth-bento">
            <div className="auth-bento-card">
              <small>Delivery</small>
              <strong>{draft?.delivery === 'dev-fallback' ? 'Dev' : 'SMTP'}</strong>
              <span>{draft?.delivery === 'dev-fallback' ? 'Local preview' : 'Google Mail'}</span>
            </div>
            <div className="auth-bento-card">
              <small>Expires</small>
              <strong>{formatSeconds(remainingSeconds)}</strong>
              <span>{remainingSeconds > 0 ? 'Remaining' : 'Expired'}</span>
            </div>
            <div className="auth-bento-card">
              <small>Max tries</small>
              <strong>5</strong>
              <span>Brute-force safe</span>
            </div>
          </div>
        </section>

        <section className="auth-card">
          {!verifiedResetToken ? (
            <>
              <div>
                <span className="lp-eyebrow">Step 2 of 2 · Verify OTP</span>
                <h2>Enter 6-digit verification code</h2>
              </div>

              {statusMessage && (
                <div className="auth-status" role="status">
                  <span>{statusMessage}</span>
                  {email && (
                    <small>
                      Target: <strong>{email}</strong> ({institutionCode})
                    </small>
                  )}
                </div>
              )}

              {draft?.devOtpCode && (
                <div className="otp-dev-banner" role="note">
                  <div>
                    <small>Local dev mode (SMTP credentials not set)</small>
                    <div>
                      OTP Code: <code>{draft.devOtpCode}</code>
                    </div>
                  </div>
                  <button type="button" className="auth-inline-link" onClick={fillDevCode}>
                    Auto-fill code
                  </button>
                </div>
              )}

              <form className="auth-form" onSubmit={(e) => void handleVerifySubmit(e)}>
                {!draft?.email && (
                  <div className="auth-form-grid">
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
                  </div>
                )}

                <div className="auth-field">
                  <span className="auth-field-head">
                    <span>6-digit code</span>
                    <span>Expires in {formatSeconds(remainingSeconds)}</span>
                  </span>
                  <div className="otp-digit-grid" role="group" aria-label="6-digit OTP code">
                    {digits.map((digit, index) => (
                      <input
                        key={index}
                        ref={(el) => {
                          inputRefs.current[index] = el;
                        }}
                        type="text"
                        inputMode="numeric"
                        autoComplete={index === 0 ? 'one-time-code' : 'off'}
                        maxLength={6}
                        aria-label={`OTP digit ${index + 1}`}
                        className="otp-digit-input"
                        value={digit}
                        autoFocus={index === 0}
                        onChange={(e) => handleDigitChange(index, e.target.value)}
                        onKeyDown={(e) => handleDigitKeyDown(index, e)}
                        onPaste={handlePasteCode}
                      />
                    ))}
                  </div>
                </div>

                {errorMessage && (
                  <div
                    role="alert"
                    className="badge red"
                    style={{ justifyContent: 'center', padding: '8px 10px' }}
                  >
                    {errorMessage}
                  </div>
                )}

                <button
                  type="submit"
                  className="lp-btn primary"
                  disabled={submitting || code.length !== CODE_LENGTH}
                >
                  {submitting
                    ? 'Verifying code…'
                    : purpose === 'PASSWORD_RESET'
                      ? 'Verify code & continue'
                      : purpose === 'EMAIL_VERIFICATION'
                        ? 'Verify email & enter workspace'
                        : 'Verify & sign in'}
                </button>

                <div className="otp-resend-row">
                  <span>Didn&apos;t receive the email?</span>
                  <button
                    type="button"
                    className="auth-inline-link"
                    disabled={resending || resendCooldown > 0}
                    onClick={() => void handleResend()}
                  >
                    {resending
                      ? 'Resending…'
                      : resendCooldown > 0
                        ? `Resend available in ${resendCooldown}s`
                        : 'Resend verification code'}
                  </button>
                </div>

                <div className="auth-footer-box">
                  <button type="button" className="auth-inline-link" onClick={onChangeEmail}>
                    ← Change email address
                  </button>
                  <button type="button" className="auth-inline-link" onClick={onBackToLogin}>
                    Password sign-in
                  </button>
                </div>
              </form>
            </>
          ) : (
            <>
              <div>
                <span className="lp-eyebrow">OTP Verified · Final Step</span>
                <h2>Set a new password</h2>
              </div>

              {statusMessage && (
                <div className="auth-status" role="status">
                  <span>{statusMessage}</span>
                </div>
              )}

              <form className="auth-form" onSubmit={(e) => void handleCompletePasswordReset(e)}>
                <label className="auth-field">
                  <span className="auth-field-head">New password (min 8 chars)</span>
                  <span className="auth-pwd-wrap">
                    <input
                      required
                      minLength={8}
                      type={showPassword ? 'text' : 'password'}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      autoComplete="new-password"
                    />
                    <button
                      type="button"
                      className="auth-pwd-toggle"
                      onClick={() => setShowPassword((prev) => !prev)}
                    >
                      {showPassword ? 'Hide' : 'Show'}
                    </button>
                  </span>
                </label>

                <label className="auth-field">
                  <span className="auth-field-head">Confirm new password</span>
                  <input
                    required
                    minLength={8}
                    type={showPassword ? 'text' : 'password'}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    autoComplete="new-password"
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
                  {submitting ? 'Updating password…' : 'Save new password'}
                </button>
              </form>
            </>
          )}
        </section>
      </main>
    </div>
  );
}
