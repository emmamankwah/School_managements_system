import assert from 'node:assert/strict';

export const API_BASE_URL = (process.env.API_BASE_URL || 'http://127.0.0.1:4000/api/v1').replace(
  /\/+$/,
  '',
);

export const SERVER_ORIGIN = API_BASE_URL.replace(/\/api\/v1$/, '');

export function createCookieClient(origin = 'http://localhost:5173') {
  const cookies = new Map();

  function captureSetCookies(response) {
    const rawList =
      typeof response.headers.getSetCookie === 'function'
        ? response.headers.getSetCookie()
        : [response.headers.get('set-cookie')].filter(Boolean);

    for (const raw of rawList) {
      const firstPart = String(raw).split(';')[0] || '';
      const eqIdx = firstPart.indexOf('=');
      if (eqIdx <= 0) continue;
      const name = firstPart.slice(0, eqIdx).trim();
      const value = firstPart.slice(eqIdx + 1).trim();
      if (!value || /max-age=0/i.test(raw)) {
        cookies.delete(name);
      } else {
        cookies.set(name, value);
      }
    }
  }

  function cookieHeader() {
    if (cookies.size === 0) return undefined;
    return Array.from(cookies.entries())
      .map(([k, v]) => `${k}=${v}`)
      .join('; ');
  }

  async function request(path, options = {}) {
    const url = path.startsWith('http')
      ? path
      : path.startsWith('/api/')
        ? `${SERVER_ORIGIN}${path}`
        : `${API_BASE_URL}${path.startsWith('/') ? path : `/${path}`}`;

    const headers = {
      Origin: origin,
      ...(options.headers || {}),
    };

    const cookie = cookieHeader();
    if (cookie) {
      headers.Cookie = cookie;
    }

    let body = options.body;
    if (body && typeof body === 'object' && !(body instanceof FormData) && !(body instanceof Uint8Array)) {
      headers['Content-Type'] = 'application/json';
      body = JSON.stringify(body);
    }

    const res = await fetch(url, {
      method: options.method || 'GET',
      headers,
      body,
    });
    captureSetCookies(res);

    const ct = res.headers.get('content-type') || '';
    const data = ct.includes('application/json')
      ? await res.json().catch(() => null)
      : await res.text().catch(() => null);

    return { status: res.status, ok: res.ok, headers: res.headers, data };
  }

  return {
    request,
    hasCookie: (name) => cookies.has(name),
    clearCookies: () => cookies.clear(),
  };
}

export async function loginWith2FaOtp(
  client,
  { institutionCode = 'adom.edupulse.gh', email, password = 'EduPulse@2026' },
) {
  const loginRes = await client.request('/auth/login', {
    method: 'POST',
    body: { institutionCode, email, password },
  });
  assert.equal(loginRes.status, 200, `Login failed for ${email}: ${JSON.stringify(loginRes.data)}`);
  assert.equal(loginRes.data?.requiresOtp, true, 'Expected 2FA OTP challenge on login');
  assert.ok(
    loginRes.data?.devOtpCode,
    'Live integration tests require devOtpCode (run backend in development mode without SMTP creds)',
  );

  const verifyRes = await client.request('/auth/otp/verify', {
    method: 'POST',
    body: {
      institutionCode,
      email,
      code: loginRes.data.devOtpCode,
      purpose: loginRes.data.purpose,
    },
  });
  assert.equal(
    verifyRes.status,
    200,
    `OTP verify failed for ${email}: ${JSON.stringify(verifyRes.data)}`,
  );
  return verifyRes.data;
}

export async function runSuite(suiteName, cases) {
  let passed = 0;
  console.log(`\n=== ${suiteName} ===`);
  for (const [name, fn] of cases) {
    try {
      await fn();
      passed += 1;
      console.log(`  ✓ ${name}`);
    } catch (err) {
      console.error(`  ✗ ${name}`);
      console.error(`    ${err instanceof Error ? err.message : String(err)}`);
      throw err;
    }
  }
  console.log(`Passed ${passed}/${cases.length} checks in ${suiteName}.`);
}
