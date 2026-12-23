import { Role } from '@prisma/client';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  assertRole,
  generatePasswordResetToken,
  hashPasswordResetToken,
  hashRefreshToken,
  issueTokenPair,
  verifyAccessToken,
  verifyPasswordResetTokenHash,
  verifyRefreshToken,
  verifyRefreshTokenHash,
} from './auth';
import { ApiError } from './http';
import { checkRateLimit, clearRateLimit, resetAllRateLimits } from './rate-limit';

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
});
