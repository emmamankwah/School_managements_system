import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { createCookieClient, loginWith2FaOtp, runSuite } from '../helpers/api.mjs';

export async function runAdminAndRbacTests() {
  const tempCode = `citest-${crypto.randomBytes(4).toString('hex')}.edupulse.gh`;
  const tempEmail = `head@${tempCode}`;
  let createdSchoolId = null;

  const sa = createCookieClient();

  try {
    await runSuite('Platform Super-Admin & Tenant Governance', [
      [
        'Blocks HEADMASTER from /admin/overview with 403',
        async () => {
          const hm = createCookieClient();
          await loginWith2FaOtp(hm, { email: 'headmaster@adom.edupulse.gh' });
          const forbidden = await hm.request('/admin/overview');
          assert.equal(forbidden.status, 403);
          await hm.request('/auth/logout', { method: 'POST' });
        },
      ],
      [
        'Allows SUPER_ADMIN to view overview, provision, suspend, reactivate, and delete a tenant school',
        async () => {
          const session = await loginWith2FaOtp(sa, {
            institutionCode: 'platform.edupulse.gh',
            email: 'superadmin@edupulse.gh',
          });
          assert.equal(session.user?.role, 'SUPER_ADMIN');

          const ov = await sa.request('/admin/overview');
          assert.equal(ov.status, 200);
          assert.ok(ov.data?.schools?.total >= 1);

          const created = await sa.request('/admin/schools', {
            method: 'POST',
            body: {
              schoolName: 'Integration Test School',
              institutionCode: tempCode,
              location: 'Kumasi',
              contactPhone: '024 555 0900',
              headmasterName: 'Dr. Integration',
              email: tempEmail,
              password: 'StrongPassword@2026',
            },
          });
          assert.equal(created.status, 201);
          createdSchoolId = created.data.id;

          // Suspend school -> tenant login must return 403
          const susp = await sa.request(`/admin/schools/${createdSchoolId}`, {
            method: 'PATCH',
            body: { status: 'SUSPENDED', suspendedReason: 'Integration test hold' },
          });
          assert.equal(susp.status, 200);

          const tenantClient = createCookieClient();
          const blockedLogin = await tenantClient.request('/auth/login', {
            method: 'POST',
            body: {
              institutionCode: tempCode,
              email: tempEmail,
              password: 'StrongPassword@2026',
            },
          });
          assert.equal(blockedLogin.status, 403);

          // Reactivate school -> tenant login succeeds with 2FA OTP challenge
          const react = await sa.request(`/admin/schools/${createdSchoolId}`, {
            method: 'PATCH',
            body: { status: 'ACTIVE' },
          });
          assert.equal(react.status, 200);

          const okLogin = await tenantClient.request('/auth/login', {
            method: 'POST',
            body: {
              institutionCode: tempCode,
              email: tempEmail,
              password: 'StrongPassword@2026',
            },
          });
          assert.equal(okLogin.status, 200);
          assert.equal(okLogin.data?.requiresOtp, true);

          // Cleanup delete
          const del = await sa.request(`/admin/schools/${createdSchoolId}`, { method: 'DELETE' });
          assert.equal(del.status, 200);
          createdSchoolId = null;
        },
      ],
    ]);
  } finally {
    if (createdSchoolId) {
      await sa.request(`/admin/schools/${createdSchoolId}`, { method: 'DELETE' }).catch(() => {});
    }
    await sa.request('/auth/logout', { method: 'POST' }).catch(() => {});
  }
}

if (import.meta.url === `file://${process.argv[1]?.replace(/\\/g, '/')}`) {
  await runAdminAndRbacTests();
}
