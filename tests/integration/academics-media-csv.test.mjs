import assert from 'node:assert/strict';
import { createCookieClient, loginWith2FaOtp, runSuite } from '../helpers/api.mjs';

export async function runAcademicsMediaCsvTests() {
  const hm = createCookieClient();
  const tc = createCookieClient();
  const st = createCookieClient();

  try {
    await loginWith2FaOtp(hm, { email: 'headmaster@adom.edupulse.gh' });
    await loginWith2FaOtp(tc, { email: 'teacher@adom.edupulse.gh' });
    await loginWith2FaOtp(st, { email: 'student@adom.edupulse.gh' });

    await runSuite('Academics, Media Uploads, CSV Import & Maintenance Lock', [
      [
        'Loads seeded classes, subjects, timetable, and student-scoped terminal report card',
        async () => {
          const [cls, sub, tt, rc] = await Promise.all([
            hm.request('/academics/classes'),
            hm.request('/academics/subjects'),
            hm.request('/academics/timetable?className=JHS%202'),
            st.request('/academics/report-cards?term=Term%201'),
          ]);
          assert.equal(cls.status, 200);
          assert.ok(cls.data.data.length >= 1);
          assert.equal(sub.status, 200);
          assert.ok(sub.data.data.length >= 1);
          assert.equal(tt.status, 200);
          assert.equal(rc.status, 200);
          assert.equal(rc.data.data.length, 1);
          assert.equal(rc.data.data[0].student.studentCode, 'EP-2024-001');
        },
      ],
      [
        'Verifies media magic-byte upload, retrieval, spoof rejection, and deletion',
        async () => {
          const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]);
          const form = new FormData();
          form.append('file', new Blob([pngBytes], { type: 'image/png' }), 'test-doc.png');
          form.append('category', 'DOCUMENT');

          const up = await hm.request('/media/upload', { method: 'POST', body: form });
          assert.equal(up.status, 201);
          assert.equal(up.data?.mimeType, 'image/png');

          const getRes = await hm.request(up.data.url);
          assert.equal(getRes.status, 200);

          const spoof = new FormData();
          spoof.append('file', new Blob(['<svg onload=alert(1)>'], { type: 'image/png' }), 'bad.png');
          spoof.append('category', 'SCHOOL_LOGO');
          const badRes = await hm.request('/media/upload', { method: 'POST', body: spoof });
          assert.equal(badRes.status, 400);

          const del = await hm.request(up.data.url, { method: 'DELETE' });
          assert.equal(del.status, 200);
        },
      ],
      [
        'Validates CSV dry-run preview with mixed valid and invalid rows',
        async () => {
          const csv =
            'studentCode,fullName,className,guardianName,guardianPhone\n' +
            'EP-DRY-1,Dry Run Student,JHS 1,Dry Guardian,024 111 2222\n' +
            'EP-DRY-BAD,,,,';
          const dry = await hm.request('/import/csv', {
            method: 'POST',
            body: { target: 'students', csvText: csv, dryRun: true },
          });
          assert.equal(dry.status, 200);
          assert.equal(dry.data?.validCount, 1);
          assert.equal(dry.data?.errorCount, 1);
        },
      ],
      [
        'Enforces portalMaintenanceLock (423 for Teacher writes, 200 for GET) and dispatches fee reminders',
        async () => {
          await hm.request('/settings', {
            method: 'PATCH',
            body: { portalMaintenanceLock: true },
          });

          const lockedWrite = await tc.request('/attendance/bulk', {
            method: 'POST',
            body: {
              className: 'JHS 2',
              date: '2026-12-23',
              entries: [{ studentId: 'EP-2024-001', status: 'PRESENT' }],
            },
          });
          assert.equal(lockedWrite.status, 423);

          const allowedRead = await tc.request('/students');
          assert.equal(allowedRead.status, 200);

          await hm.request('/settings', {
            method: 'PATCH',
            body: { portalMaintenanceLock: false },
          });

          const notif = await hm.request('/notifications/dispatch', {
            method: 'POST',
            body: { type: 'FEE_REMINDERS' },
          });
          assert.equal(notif.status, 200);
          assert.equal(notif.data?.ok, true);
        },
      ],
    ]);
  } finally {
    await hm.request('/settings', { method: 'PATCH', body: { portalMaintenanceLock: false } }).catch(() => {});
    await Promise.all([
      hm.request('/auth/logout', { method: 'POST' }).catch(() => {}),
      tc.request('/auth/logout', { method: 'POST' }).catch(() => {}),
      st.request('/auth/logout', { method: 'POST' }).catch(() => {}),
    ]);
  }
}

if (import.meta.url === `file://${process.argv[1]?.replace(/\\/g, '/')}`) {
  await runAcademicsMediaCsvTests();
}
