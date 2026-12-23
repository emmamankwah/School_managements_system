import { Role } from '@prisma/client';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { NO_STORE_HEADERS, requireAuth } from '@/lib/auth';
import { handleRoute, parseJsonBody } from '@/lib/http';
import { dispatchSchoolNotifications } from '@/lib/notifications';
import { prisma } from '@/lib/prisma';

const dispatchSchema = z.object({
  type: z.enum(['FEE_REMINDERS', 'ATTENDANCE_ALERTS', 'WEEKLY_DIGEST']),
  date: z
    .string()
    .refine((val) => !Number.isNaN(Date.parse(val)), 'Invalid date')
    .optional(),
});

export async function POST(req: NextRequest) {
  return handleRoute(async () => {
    const user = await requireAuth(req, [Role.HEADMASTER, Role.BURSAR]);
    const dto = await parseJsonBody(req, dispatchSchema);

    const result = await dispatchSchoolNotifications({
      schoolId: user.schoolId,
      type: dto.type,
      date: dto.date,
    });

    await prisma.settingsAuditLog.create({
      data: {
        schoolId: user.schoolId,
        actorUserId: user.userId,
        actorName: user.fullName,
        actorRole: user.role,
        section: 'notifications',
        summary: result.summary,
        changesJson: [
          {
            field: result.type.toLowerCase(),
            from: '0',
            to: `${result.recipientCount} recipient(s) via ${result.delivery}`,
          },
        ],
      },
    });

    return NextResponse.json({ ok: true, ...result }, { headers: NO_STORE_HEADERS });
  });
}
