import { AttendanceStatus, FeeStatus } from '@prisma/client';
import { ApiError } from './http';
import { sendSchoolEmail } from './mailer';
import { prisma } from './prisma';

export type NotificationDispatchType = 'FEE_REMINDERS' | 'ATTENDANCE_ALERTS' | 'WEEKLY_DIGEST';

export interface SmsSendResult {
  delivery: 'sms-gateway' | 'dev-fallback';
}

export function isSmsGatewayConfigured(env: NodeJS.ProcessEnv = process.env): boolean {
  return Boolean(env.SMS_PROVIDER_URL?.trim() && env.SMS_API_KEY?.trim());
}

export async function sendSmsAlert(
  input: { to: string; message: string },
  fetchImpl: typeof fetch = fetch,
): Promise<SmsSendResult> {
  const url = process.env.SMS_PROVIDER_URL?.trim();
  const apiKey = process.env.SMS_API_KEY?.trim();
  const senderId = process.env.SMS_SENDER_ID?.trim() || 'EduPulse';

  if (!url || !apiKey) {
    console.info(`[EduPulse Dev SMS] to=${input.to} sender=${senderId} msg="${input.message}"`);
    return { delivery: 'dev-fallback' };
  }

  const res = await fetchImpl(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      sender: senderId,
      to: input.to,
      message: input.message,
    }),
  });

  if (!res.ok) {
    throw new ApiError(502, `SMS gateway responded with status ${res.status}.`);
  }

  return { delivery: 'sms-gateway' };
}

export async function dispatchSchoolNotifications(input: {
  schoolId: string;
  type: NotificationDispatchType;
  date?: string;
}): Promise<{
  type: NotificationDispatchType;
  delivery: 'smtp' | 'sms-gateway' | 'dev-fallback';
  recipientCount: number;
  summary: string;
}> {
  const school = await prisma.school.findUnique({
    where: { id: input.schoolId },
    include: { settings: true },
  });
  if (!school || !school.settings) {
    throw new ApiError(404, 'School settings not found.');
  }

  const settings = school.settings;

  if (input.type === 'FEE_REMINDERS') {
    if (!settings.smsFeeReminders) {
      throw new ApiError(400, 'SMS Fee Reminders are currently disabled in School Settings.');
    }

    const invoices = await prisma.feeInvoice.findMany({
      where: {
        schoolId: school.id,
        status: { in: [FeeStatus.UNPAID, FeeStatus.PART_PAID, FeeStatus.OVERDUE] },
        balancePesewas: { gt: 0 },
      },
      include: {
        student: { select: { fullName: true, guardianName: true, guardianPhone: true } },
      },
      take: 250,
    });

    let delivery: 'sms-gateway' | 'dev-fallback' = isSmsGatewayConfigured()
      ? 'sms-gateway'
      : 'dev-fallback';

    for (const inv of invoices) {
      const balance = (inv.balancePesewas / 100).toLocaleString('en-GH', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });
      const res = await sendSmsAlert({
        to: inv.student.guardianPhone,
        message: `${school.schoolName}: Dear ${inv.student.guardianName}, ${inv.student.fullName} has an outstanding ${inv.term} fee balance of ${settings.currencyCode} ${balance} (Ref: ${inv.invoiceCode}).`,
      });
      delivery = res.delivery;
    }

    return {
      type: 'FEE_REMINDERS',
      delivery,
      recipientCount: invoices.length,
      summary:
        invoices.length > 0
          ? `Dispatched ${invoices.length} fee balance reminder(s) (${delivery}).`
          : 'No unpaid or overdue invoices require reminders.',
    };
  }

  if (input.type === 'ATTENDANCE_ALERTS') {
    if (!settings.smsAttendanceAlerts) {
      throw new ApiError(400, 'SMS Attendance Alerts are currently disabled in School Settings.');
    }

    const targetDate = input.date ? new Date(input.date) : new Date();
    const isoDay = targetDate.toISOString().slice(0, 10);
    const records = await prisma.attendance.findMany({
      where: {
        schoolId: school.id,
        date: new Date(isoDay),
        status: { in: [AttendanceStatus.ABSENT, AttendanceStatus.LATE] },
      },
      include: {
        student: { select: { fullName: true, guardianName: true, guardianPhone: true } },
      },
      take: 250,
    });

    let delivery: 'sms-gateway' | 'dev-fallback' = isSmsGatewayConfigured()
      ? 'sms-gateway'
      : 'dev-fallback';

    for (const row of records) {
      const label = row.status === AttendanceStatus.ABSENT ? 'absent' : 'late';
      const res = await sendSmsAlert({
        to: row.student.guardianPhone,
        message: `${school.schoolName}: Dear ${row.student.guardianName}, ${row.student.fullName} (${row.className}) was marked ${label} on ${isoDay}.`,
      });
      delivery = res.delivery;
    }

    return {
      type: 'ATTENDANCE_ALERTS',
      delivery,
      recipientCount: records.length,
      summary:
        records.length > 0
          ? `Dispatched ${records.length} attendance alert(s) for ${isoDay} (${delivery}).`
          : `No absent or late students recorded on ${isoDay}.`,
    };
  }

  // WEEKLY_DIGEST
  if (!settings.emailWeeklyDigest) {
    throw new ApiError(
      400,
      'Weekly Leadership Email Digest is currently disabled in School Settings.',
    );
  }

  const [studentCount, teacherCount, feeAgg, attendTotal, attendPresent] = await Promise.all([
    prisma.student.count({ where: { schoolId: school.id } }),
    prisma.teacher.count({ where: { schoolId: school.id } }),
    prisma.feeInvoice.aggregate({
      where: { schoolId: school.id, term: settings.currentTerm },
      _sum: { amountPesewas: true, paidPesewas: true, balancePesewas: true },
    }),
    prisma.attendance.count({ where: { schoolId: school.id, term: settings.currentTerm } }),
    prisma.attendance.count({
      where: {
        schoolId: school.id,
        term: settings.currentTerm,
        status: { in: [AttendanceStatus.PRESENT, AttendanceStatus.LATE] },
      },
    }),
  ]);

  const attendRate = attendTotal > 0 ? Math.round((attendPresent / attendTotal) * 1000) / 10 : 100;
  const collected = ((feeAgg._sum.paidPesewas ?? 0) / 100).toLocaleString('en-GH');
  const expected = ((feeAgg._sum.amountPesewas ?? 0) / 100).toLocaleString('en-GH');
  const outstanding = ((feeAgg._sum.balancePesewas ?? 0) / 100).toLocaleString('en-GH');

  const emailRes = await sendSchoolEmail({
    to: school.contactEmail,
    subject: `${school.schoolName} — Weekly Leadership Digest (${settings.currentTerm})`,
    text: [
      `Weekly Leadership Summary for ${school.schoolName} (${settings.academicYear} · ${settings.currentTerm})`,
      '',
      `Enrolled Students: ${studentCount}`,
      `Active Teachers: ${teacherCount}`,
      `Term Attendance Rate: ${attendRate}% (${attendPresent}/${attendTotal} sessions)`,
      `Fees Collected: ${settings.currencyCode} ${collected} of ${settings.currencyCode} ${expected} (Outstanding: ${settings.currencyCode} ${outstanding})`,
    ].join('\n'),
    html: `<h2>${school.schoolName} — Weekly Leadership Digest</h2>
<p><strong>${settings.academicYear} · ${settings.currentTerm}</strong></p>
<ul>
  <li><strong>Enrolled Students:</strong> ${studentCount}</li>
  <li><strong>Active Teachers:</strong> ${teacherCount}</li>
  <li><strong>Attendance Rate:</strong> ${attendRate}%</li>
  <li><strong>Fees Collected:</strong> ${settings.currencyCode} ${collected} / ${settings.currencyCode} ${expected} (Outstanding: ${settings.currencyCode} ${outstanding})</li>
</ul>`,
  });

  return {
    type: 'WEEKLY_DIGEST',
    delivery: emailRes.delivery,
    recipientCount: 1,
    summary: `Sent weekly leadership digest to ${school.contactEmail} (${emailRes.delivery}).`,
  };
}
