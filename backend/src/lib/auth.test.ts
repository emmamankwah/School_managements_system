import { Role } from '@prisma/client';
import { describe, expect, it } from 'vitest';
import { assertRole, issueTokenPair, verifyAccessToken, verifyRefreshToken } from './auth';
import { ApiError } from './http';

describe('auth JWT & RBAC helpers', () => {
  it('issues and verifies signed access and refresh token pairs', async () => {
    const claims = {
      sub: 'user-1',
      schoolId: 'school-1',
      institutionCode: 'adom.edupulse.gh',
      email: 'headmaster@adom.edupulse.gh',
      fullName: 'Dr. Ama Ofori',
      role: Role.HEADMASTER,
    };

    const { accessToken, refreshToken } = await issueTokenPair(claims);
    const verifiedAccess = await verifyAccessToken(accessToken);
    const verifiedRefresh = await verifyRefreshToken(refreshToken);

    expect(verifiedAccess.sub).toBe(claims.sub);
    expect(verifiedAccess.schoolId).toBe(claims.schoolId);
    expect(verifiedAccess.role).toBe(Role.HEADMASTER);
    expect(verifiedRefresh.sub).toBe(claims.sub);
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
});
