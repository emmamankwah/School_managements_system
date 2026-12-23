import nodemailer, { type Transporter } from 'nodemailer';
import { OtpPurpose } from '@prisma/client';
import { ApiError } from './http';

export interface GoogleSmtpConfig {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
  from: string;
}

export interface SendOtpEmailInput {
  to: string;
  recipientName: string;
  schoolName: string;
  code: string;
  purpose: OtpPurpose;
  expiresInMinutes: number;
}

export interface SendOtpEmailResult {
  delivery: 'smtp' | 'dev-fallback';
  messageId?: string;
}

let cachedTransporter: Transporter | null = null;
let cachedTransporterKey = '';

export function getGoogleSmtpConfig(env: NodeJS.ProcessEnv = process.env): GoogleSmtpConfig {
  const host = (env.SMTP_HOST || 'smtp.gmail.com').trim();
  const parsedPort = Number(env.SMTP_PORT || '465');
  const port = Number.isFinite(parsedPort) && parsedPort > 0 ? Math.floor(parsedPort) : 465;
  const secure =
    env.SMTP_SECURE !== undefined
      ? env.SMTP_SECURE.trim().toLowerCase() === 'true'
      : port === 465;
  const user = (env.SMTP_USER || '').trim();
  const pass = (env.SMTP_PASS || '').trim();
  const from = (env.SMTP_FROM || (user ? `EduPulse Ghana <${user}>` : 'EduPulse Ghana <no-reply@edupulse.gh>')).trim();

  return { host, port, secure, user, pass, from };
}

export function isGoogleSmtpConfigured(env: NodeJS.ProcessEnv = process.env): boolean {
  const cfg = getGoogleSmtpConfig(env);
  return Boolean(cfg.host && cfg.user && cfg.pass);
}

function getTransporter(cfg: GoogleSmtpConfig): Transporter {
  const key = `${cfg.host}:${cfg.port}:${cfg.secure}:${cfg.user}:${cfg.pass.length}`;
  if (!cachedTransporter || cachedTransporterKey !== key) {
    cachedTransporter = nodemailer.createTransport({
      host: cfg.host,
      port: cfg.port,
      secure: cfg.secure,
      auth: {
        user: cfg.user,
        pass: cfg.pass,
      },
      ...(cfg.host === 'smtp.gmail.com' ? { requireTLS: !cfg.secure } : {}),
    });
    cachedTransporterKey = key;
  }
  return cachedTransporter;
}

export function resetMailerTransportCache(): void {
  cachedTransporter = null;
  cachedTransporterKey = '';
}

function describePurpose(purpose: OtpPurpose): { subjectLabel: string; actionPhrase: string } {
  switch (purpose) {
    case OtpPurpose.PASSWORD_RESET:
      return {
        subjectLabel: 'Password Reset Code',
        actionPhrase: 'reset your portal password',
      };
    case OtpPurpose.EMAIL_VERIFICATION:
      return {
        subjectLabel: 'Email Verification Code',
        actionPhrase: 'verify your email address',
      };
    case OtpPurpose.LOGIN:
    default:
      return {
        subjectLabel: 'One-Time Sign-In Code',
        actionPhrase: 'sign in to your school portal',
      };
  }
}

export function buildOtpEmailContent(input: SendOtpEmailInput): {
  subject: string;
  text: string;
  html: string;
} {
  const { subjectLabel, actionPhrase } = describePurpose(input.purpose);
  const subject = `${input.code} is your ${input.schoolName} ${subjectLabel}`;

  const text = [
    `Hello ${input.recipientName},`,
    '',
    `Use the 6-digit verification code below to ${actionPhrase} on ${input.schoolName} (EduPulse Ghana):`,
    '',
    `    ${input.code}`,
    '',
    `This code expires in ${input.expiresInMinutes} minutes and can only be used once.`,
    'If you did not request this code, you can safely ignore this email.',
  ].join('\n');

  const safeSchool = escapeHtml(input.schoolName);
  const safeName = escapeHtml(input.recipientName);
  const safeCode = escapeHtml(input.code);

  const html = `<!doctype html>
<html>
  <body style="margin:0;padding:24px;background:#f4f7fb;font-family:Inter,Segoe UI,Arial,sans-serif;color:#0f172a;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;margin:0 auto;background:#ffffff;border-radius:14px;border:1px solid #e2e8f0;overflow:hidden;">
      <tr>
        <td style="padding:24px 28px;background:#1e3a8a;color:#ffffff;">
          <div style="font-size:12px;letter-spacing:0.08em;text-transform:uppercase;opacity:0.85;">EduPulse Ghana</div>
          <div style="font-size:20px;font-weight:700;margin-top:4px;">${safeSchool}</div>
        </td>
      </tr>
      <tr>
        <td style="padding:28px;">
          <p style="margin:0 0 12px;font-size:15px;">Hello <strong>${safeName}</strong>,</p>
          <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#334155;">
            Use the 6-digit one-time verification code below to ${actionPhrase}:
          </p>
          <div style="text-align:center;margin:20px 0 24px;">
            <span style="display:inline-block;padding:14px 28px;font-size:30px;font-weight:800;letter-spacing:0.28em;color:#1e3a8a;background:#eff6ff;border:1px solid #bfdbfe;border-radius:10px;">
              ${safeCode}
            </span>
          </div>
          <p style="margin:0 0 10px;font-size:13px;color:#475569;">
            This code expires in <strong>${input.expiresInMinutes} minutes</strong> and can only be used once.
          </p>
          <p style="margin:0;font-size:12px;color:#64748b;">
            If you did not request this verification code, please ignore this message.
          </p>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  return { subject, text, html };
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export async function sendOtpEmail(
  input: SendOtpEmailInput,
  customTransporter?: Transporter,
): Promise<SendOtpEmailResult> {
  const cfg = getGoogleSmtpConfig();
  const { subject, text, html } = buildOtpEmailContent(input);

  if (!customTransporter && !isGoogleSmtpConfigured()) {
    if (process.env.NODE_ENV === 'production') {
      throw new ApiError(
        503,
        'Email OTP delivery is not configured. Set SMTP_USER and SMTP_PASS (Google App Password) in the server environment.',
      );
    }
    console.info(
      `[EduPulse Dev OTP] to=${input.to} purpose=${input.purpose} code=${input.code} expiresIn=${input.expiresInMinutes}m`,
    );
    return { delivery: 'dev-fallback' };
  }

  try {
    const transporter = customTransporter ?? getTransporter(cfg);
    const info = await transporter.sendMail({
      from: cfg.from,
      to: input.to,
      subject,
      text,
      html,
    });
    return {
      delivery: 'smtp',
      messageId: info.messageId,
    };
  } catch (err) {
    console.error('[EduPulse Google SMTP Error]', err);
    throw new ApiError(
      502,
      'Failed to send verification code via Google SMTP. Verify SMTP credentials and try again.',
    );
  }
}

export async function sendSchoolEmail(
  input: { to: string; subject: string; text: string; html: string },
  customTransporter?: Transporter,
): Promise<SendOtpEmailResult> {
  const cfg = getGoogleSmtpConfig();

  if (!customTransporter && !isGoogleSmtpConfigured()) {
    if (process.env.NODE_ENV === 'production') {
      throw new ApiError(
        503,
        'Google SMTP is not configured. Set SMTP_USER and SMTP_PASS in the server environment.',
      );
    }
    console.info(`[EduPulse Dev Email] to=${input.to} subject="${input.subject}"`);
    return { delivery: 'dev-fallback' };
  }

  try {
    const transporter = customTransporter ?? getTransporter(cfg);
    const info = await transporter.sendMail({
      from: cfg.from,
      to: input.to,
      subject: input.subject,
      text: input.text,
      html: input.html,
    });
    return {
      delivery: 'smtp',
      messageId: info.messageId,
    };
  } catch (err) {
    console.error('[EduPulse Google SMTP Error]', err);
    throw new ApiError(502, 'Failed to send email via Google SMTP.');
  }
}
