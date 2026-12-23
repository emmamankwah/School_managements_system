import { OtpPurpose } from '@prisma/client';
import type { Transporter } from 'nodemailer';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from './http';
import {
  buildOtpEmailContent,
  getGoogleSmtpConfig,
  isGoogleSmtpConfigured,
  resetMailerTransportCache,
  sendOtpEmail,
  sendSchoolEmail,
} from './mailer';
import { sendSmsAlert } from './notifications';

describe('Google SMTP mailer & OTP email builder', () => {
  afterEach(() => {
    resetMailerTransportCache();
    vi.restoreAllMocks();
  });

  it('defaults to Google SMTP (smtp.gmail.com:465 TLS) and detects credentials', () => {
    const emptyCfg = getGoogleSmtpConfig({ NODE_ENV: 'test' });
    expect(emptyCfg.host).toBe('smtp.gmail.com');
    expect(emptyCfg.port).toBe(465);
    expect(emptyCfg.secure).toBe(true);
    expect(isGoogleSmtpConfigured({ NODE_ENV: 'test' })).toBe(false);

    const configuredEnv: NodeJS.ProcessEnv = {
      NODE_ENV: 'test',
      SMTP_HOST: 'smtp.gmail.com',
      SMTP_PORT: '587',
      SMTP_SECURE: 'false',
      SMTP_USER: 'school@gmail.com',
      SMTP_PASS: 'abcd efgh ijkl mnop',
    };
    const cfg = getGoogleSmtpConfig(configuredEnv);
    expect(cfg.port).toBe(587);
    expect(cfg.secure).toBe(false);
    expect(cfg.from).toBe('EduPulse Ghana <school@gmail.com>');
    expect(isGoogleSmtpConfigured(configuredEnv)).toBe(true);
  });

  it('renders plain-text and HTML OTP emails with HTML escaping', () => {
    const content = buildOtpEmailContent({
      to: 'headmaster@adom.edupulse.gh',
      recipientName: 'Dr. <Ama> & Ofori',
      schoolName: 'Adom "Academy"',
      code: '482910',
      purpose: OtpPurpose.LOGIN,
      expiresInMinutes: 10,
    });

    expect(content.subject).toContain('482910');
    expect(content.subject).toContain('One-Time Sign-In Code');
    expect(content.text).toContain('482910');
    expect(content.html).toContain('482910');
    expect(content.html).toContain('Dr. &lt;Ama&gt; &amp; Ofori');
    expect(content.html).toContain('Adom &quot;Academy&quot;');
  });

  it('delivers OTP email via custom SMTP transporter and wraps transport errors in ApiError(502)', async () => {
    const sendMail = vi.fn().mockResolvedValue({ messageId: '<msg-123@gmail.com>' });
    const fakeTransport = { sendMail } as unknown as Transporter;

    const result = await sendOtpEmail(
      {
        to: 'teacher@adom.edupulse.gh',
        recipientName: 'Kwame Mensah',
        schoolName: 'Adom Academy',
        code: '123456',
        purpose: OtpPurpose.PASSWORD_RESET,
        expiresInMinutes: 10,
      },
      fakeTransport,
    );

    expect(result).toEqual({ delivery: 'smtp', messageId: '<msg-123@gmail.com>' });
    expect(sendMail).toHaveBeenCalledTimes(1);
    expect(sendMail.mock.calls[0]?.[0]?.to).toBe('teacher@adom.edupulse.gh');
    expect(sendMail.mock.calls[0]?.[0]?.subject).toContain('Password Reset Code');

    const failingTransport = {
      sendMail: vi.fn().mockRejectedValue(new Error('Invalid Google App Password')),
    } as unknown as Transporter;

    await expect(
      sendOtpEmail(
        {
          to: 'teacher@adom.edupulse.gh',
          recipientName: 'Kwame Mensah',
          schoolName: 'Adom Academy',
          code: '123456',
          purpose: OtpPurpose.LOGIN,
          expiresInMinutes: 10,
        },
        failingTransport,
      ),
    ).rejects.toThrow(ApiError);
  });

  it('falls back gracefully in development when SMTP credentials are not configured', async () => {
    const infoSpy = vi.spyOn(console, 'info').mockImplementation(() => {});
    const prevUser = process.env.SMTP_USER;
    const prevPass = process.env.SMTP_PASS;
    delete process.env.SMTP_USER;
    delete process.env.SMTP_PASS;

    try {
      const res = await sendOtpEmail({
        to: 'headmaster@adom.edupulse.gh',
        recipientName: 'Dr. Ama Ofori',
        schoolName: 'Adom Academy',
        code: '654321',
        purpose: OtpPurpose.LOGIN,
        expiresInMinutes: 10,
      });
      expect(res.delivery).toBe('dev-fallback');
      expect(infoSpy).toHaveBeenCalledWith(expect.stringContaining('654321'));
    } finally {
      if (prevUser !== undefined) process.env.SMTP_USER = prevUser;
      if (prevPass !== undefined) process.env.SMTP_PASS = prevPass;
    }
  });

  it('dispatches generic school emails and SMS alerts cleanly with dev-fallback and gateway modes', async () => {
    const sendMail = vi.fn().mockResolvedValue({ messageId: '<digest-1@gmail.com>' });
    const fakeTransport = { sendMail } as unknown as Transporter;
    const emailRes = await sendSchoolEmail(
      {
        to: 'headmaster@adom.edupulse.gh',
        subject: 'Weekly Digest',
        text: 'Summary',
        html: '<p>Summary</p>',
      },
      fakeTransport,
    );
    expect(emailRes.delivery).toBe('smtp');

    const infoSpy = vi.spyOn(console, 'info').mockImplementation(() => {});
    const prevUrl = process.env.SMS_PROVIDER_URL;
    delete process.env.SMS_PROVIDER_URL;
    try {
      const smsFallback = await sendSmsAlert({ to: '0245550100', message: 'Test alert' });
      expect(smsFallback.delivery).toBe('dev-fallback');
      expect(infoSpy).toHaveBeenCalledWith(expect.stringContaining('0245550100'));
    } finally {
      if (prevUrl !== undefined) process.env.SMS_PROVIDER_URL = prevUrl;
    }
  });
});
