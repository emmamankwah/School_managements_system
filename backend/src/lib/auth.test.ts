import { Role } from '@prisma/client';
import { NextRequest, NextResponse } from 'next/server';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  ACCESS_COOKIE_NAME,
  assertRole,
  clearAuthCookies,
  extractBearerToken,
  extractRefreshToken,
  generateOtpCode,
  generatePasswordResetToken,
  hashOtpCode,
  hashPasswordResetToken,
  hashRefreshToken,
  issueTokenPair,
  REFRESH_COOKIE_NAME,
  setAuthCookies,
  verifyAccessToken,
  verifyOtpCodeHash,
  verifyPasswordResetTokenHash,
  verifyRefreshToken,
  verifyRefreshTokenHash,
} from './auth';
import { ApiError } from './http';
import {
  checkRateLimit,
  checkRateLimitDistributed,
  clearRateLimit,
  clearRateLimitDistributed,
  resetAllRateLimits,
} from './rate-limit';

describe('auth JWT, refresh hashing, rate limiting & RBAC helpers', () => {
  const claims = {
    sub: 'user-1',
    schoolId: 'school-1',
    institutionCode: 'adom.edupulse.gh',
    email: 'headmaster@adom.edupulse.gh',
    fullName: 'Dr. Ama Ofori',
    role: Role.HEADMASTER,
  };

  beforeEach(() => {
    resetAllRateLimits();
  });

  it('issues and verifies signed access and refresh token pairs with unique jti', async () => {
    const pair1 = await issueTokenPair(claims);
    const pair2 = await issueTokenPair(claims);

    const verifiedAccess = await verifyAccessToken(pair1.accessToken);
    const verifiedRefresh = await verifyRefreshToken(pair1.refreshToken);

    expect(verifiedAccess.sub).toBe(claims.sub);
    expect(verifiedAccess.schoolId).toBe(claims.schoolId);
    expect(verifiedAccess.role).toBe(Role.HEADMASTER);
    expect(verifiedAccess.jti).toBeTruthy();
    expect(verifiedRefresh.sub).toBe(claims.sub);
    expect(pair1.refreshToken).not.toBe(pair2.refreshToken);
  });

  it('prevents access/refresh token type confusion', async () => {
    const { accessToken, refreshToken } = await issueTokenPair(claims);
    await expect(verifyAccessToken(refreshToken)).rejects.toThrow(ApiError);
    await expect(verifyRefreshToken(accessToken)).rejects.toThrow(ApiError);
  });

  it('distinguishes rotated refresh tokens beyond 72 bytes (no bcrypt truncation bug)', async () => {
    const first = await issueTokenPair(claims);
    const second = await issueTokenPair(claims);

    // JWTs are > 200 chars and share the first 72+ header/payload bytes
    expect(first.refreshToken.length).toBeGreaterThan(150);
    expect(first.refreshToken.slice(0, 72)).toBe(second.refreshToken.slice(0, 72));

    const secondHash = hashRefreshToken(second.refreshToken);
    expect(verifyRefreshTokenHash(second.refreshToken, secondHash)).toBe(true);
    expect(verifyRefreshTokenHash(first.refreshToken, secondHash)).toBe(false);
  });

  it('rejects tampered tokens with 401 ApiError', async () => {
    await expect(verifyAccessToken('not.a.valid.jwt')).rejects.toThrow(ApiError);
  });

  it('enforces allowed roles via assertRole', () => {
    expect(() =>
      assertRole({ role: Role.BURSAR }, [Role.HEADMASTER, Role.BURSAR]),
    ).not.toThrow();

    expect(() =>
      assertRole({ role: Role.TEACHER }, [Role.HEADMASTER]),
    ).toThrow(ApiError);
  });

  it('enforces sliding-window rate limits with 429 and supports reset on clear', () => {
    checkRateLimit('login:test', 2, 60_000);
    checkRateLimit('login:test', 2, 60_000);
    expect(() => checkRateLimit('login:test', 2, 60_000)).toThrow(ApiError);

    clearRateLimit('login:test');
    expect(() => checkRateLimit('login:test', 2, 60_000)).not.toThrow();
  });

  it('generates and verifies HMAC-SHA256 password reset tokens with domain separation', () => {
    const token1 = generatePasswordResetToken();
    const token2 = generatePasswordResetToken();

    expect(token1).toHaveLength(64);
    expect(token1).not.toBe(token2);

    const hash1 = hashPasswordResetToken(token1);
    expect(verifyPasswordResetTokenHash(token1, hash1)).toBe(true);
    expect(verifyPasswordResetTokenHash(token2, hash1)).toBe(false);
    // Domain separation from refresh token hashes
    expect(hash1).not.toBe(hashRefreshToken(token1));
  });

  it('sets and clears HttpOnly auth cookies and extracts tokens from cookies or headers', async () => {
    const tokens = await issueTokenPair(claims);
    const res = NextResponse.json({ ok: true });
    setAuthCookies(res, tokens);

    const accessCookie = res.cookies.get(ACCESS_COOKIE_NAME);
    const refreshCookie = res.cookies.get(REFRESH_COOKIE_NAME);
    expect(accessCookie?.value).toBe(tokens.accessToken);
    expect(accessCookie?.httpOnly).toBe(true);
    expect(accessCookie?.sameSite).toBe('lax');
    expect(refreshCookie?.value).toBe(tokens.refreshToken);
    expect(refreshCookie?.httpOnly).toBe(true);
    expect(refreshCookie?.path).toBe('/api/v1/auth');

    const cookieReq = new NextRequest('http://localhost:4000/api/v1/auth/me', {
      headers: {
        cookie: `${ACCESS_COOKIE_NAME}=${tokens.accessToken}; ${REFRESH_COOKIE_NAME}=${tokens.refreshToken}`,
      },
    });
    expect(extractBearerToken(cookieReq)).toBe(tokens.accessToken);
    expect(extractRefreshToken(cookieReq)).toBe(tokens.refreshToken);

    const headerReq = new NextRequest('http://localhost:4000/api/v1/auth/me', {
      headers: { authorization: `Bearer ${tokens.accessToken}` },
    });
    expect(extractBearerToken(headerReq)).toBe(tokens.accessToken);

    clearAuthCookies(res);
    expect(res.cookies.get(ACCESS_COOKIE_NAME)?.maxAge).toBe(0);
    expect(res.cookies.get(REFRESH_COOKIE_NAME)?.maxAge).toBe(0);
  });

  it('generates 6-digit OTPs and binds HMAC-SHA256 hashes to user and purpose', () => {
    const code = generateOtpCode();
    expect(code).toMatch(/^\d{6}$/);

    const hash = hashOtpCode('user-1', 'LOGIN', code);
    expect(verifyOtpCodeHash('user-1', 'LOGIN', code, hash)).toBe(true);
    expect(verifyOtpCodeHash('user-1', 'LOGIN', '000000' === code ? '111111' : '000000', hash)).toBe(false);
    // Domain separation across user and purpose
    expect(verifyOtpCodeHash('user-2', 'LOGIN', code, hash)).toBe(false);
    expect(verifyOtpCodeHash('user-1', 'PASSWORD_RESET', code, hash)).toBe(false);
  });

  it('enforces distributed rate limits via pluggable Redis store', async () => {
    const counts = new Map<string, number>();
    const fakeStore = {
      async increment(key: string, windowMs: number) {
        const next = (counts.get(key) ?? 0) + 1;
        counts.set(key, next);
        return { count: next, ttlMs: windowMs };
      },
      async clear(key: string) {
        counts.delete(key);
      },
    };

    await checkRateLimitDistributed('dist:test', 2, 60_000, fakeStore);
    await checkRateLimitDistributed('dist:test', 2, 60_000, fakeStore);
    await expect(checkRateLimitDistributed('dist:test', 2, 60_000, fakeStore)).rejects.toThrow(
      ApiError,
    );

    await clearRateLimitDistributed('dist:test', fakeStore);
    await expect(
      checkRateLimitDistributed('dist:test', 2, 60_000, fakeStore),
    ).resolves.toBeUndefined();
  });
});
