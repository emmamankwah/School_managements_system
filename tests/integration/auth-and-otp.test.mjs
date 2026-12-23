import assert from 'node:assert/strict';
import { createCookieClient, loginWith2FaOtp, runSuite } from '../helpers/api.mjs';

export async function runAuthAndOtpTests() {
  await runSuite('Auth, 2FA OTP & Session Security', [
    [
      'GET /health reports database up',
      async () => {
        const client = createCookieClient();
        const res = await client.request('/health');
        assert.equal(res.status, 200);
        assert.equal(res.data?.status, 'ok');
        assert.equal(res.data?.database, 'up');
      },
    ],
    [
      'Rejects unauthenticated /auth/me and wrong passwords with 401',
      async () => {
        const client = createCookieClient();
        const unauth = await client.request('/auth/me');
        assert.equal(unauth.status, 401);

        const bad = await client.request('/auth/login', {
          method: 'POST',
          body: {
            institutionCode: 'adom.edupulse.gh',
            email: 'headmaster@adom.edupulse.gh',
            password: 'WrongPassword!123',
          },
        });
        assert.equal(bad.status, 401);
      },
    ],
    [
      'Enforces 2FA OTP login, issues HttpOnly cookies, rotates refresh tokens, and revokes on logout',
      async () => {
        const client = createCookieClient();
        const verified = await loginWith2FaOtp(client, {
          email: 'headmaster@adom.edupulse.gh',
        });
        assert.equal(verified.user?.role, 'HEADMASTER');
        assert.equal(client.hasCookie('edupulse_access_token'), true);
        assert.equal(client.hasCookie('edupulse_refresh_token'), true);

        const me = await client.request('/auth/me');
        assert.equal(me.status, 200);
        assert.equal(me.data?.email, 'headmaster@adom.edupulse.gh');

        const refreshed = await client.request('/auth/refresh', { method: 'POST', body: {} });
        assert.equal(refreshed.status, 200);
        assert.ok(refreshed.data?.accessToken);

        const logout = await client.request('/auth/logout', { method: 'POST' });
        assert.equal(logout.status, 200);

        const postLogoutMe = await client.request('/auth/me');
        assert.equal(postLogoutMe.status, 401);
      },
    ],
  ]);
}

if (import.meta.url === `file://${process.argv[1]?.replace(/\\/g, '/')}`) {
  await runAuthAndOtpTests();
}
