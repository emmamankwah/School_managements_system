import { Role } from '@prisma/client';
import { SignJWT, jwtVerify } from 'jose';
import type { NextRequest } from 'next/server';
import { ApiError } from './http';
import { prisma } from './prisma';

export interface AuthenticatedUser {
  userId: string;
  schoolId: string;
  institutionCode: string;
  email: string;
  fullName: string;
  role: Role;
}

export interface JwtClaims {
  sub: string;
  schoolId: string;
  institutionCode: string;
  email: string;
  fullName: string;
  role: Role;
}

function getSecretKey(envVar: 'JWT_ACCESS_SECRET' | 'JWT_REFRESH_SECRET', fallback: string): Uint8Array {
  return new TextEncoder().encode(process.env[envVar] || fallback);
}

export async function issueTokenPair(claims: JwtClaims) {
  const accessSecret = getSecretKey('JWT_ACCESS_SECRET', 'dev-access-secret-change-me-32chars');
  const refreshSecret = getSecretKey('JWT_REFRESH_SECRET', 'dev-refresh-secret-change-me-32chars');
  const accessExp = process.env.JWT_ACCESS_EXPIRES_IN || '15m';
  const refreshExp = process.env.JWT_REFRESH_EXPIRES_IN || '7d';

  const [accessToken, refreshToken] = await Promise.all([
    new SignJWT({
      schoolId: claims.schoolId,
      institutionCode: claims.institutionCode,
      email: claims.email,
      fullName: claims.fullName,
      role: claims.role,
    })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(claims.sub)
      .setIssuedAt()
      .setExpirationTime(accessExp)
      .sign(accessSecret),
    new SignJWT({
      schoolId: claims.schoolId,
      institutionCode: claims.institutionCode,
      email: claims.email,
      fullName: claims.fullName,
      role: claims.role,
    })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(claims.sub)
      .setIssuedAt()
      .setExpirationTime(refreshExp)
      .sign(refreshSecret),
  ]);

  return { accessToken, refreshToken };
}

export async function verifyAccessToken(token: string): Promise<JwtClaims> {
  const secret = getSecretKey('JWT_ACCESS_SECRET', 'dev-access-secret-change-me-32chars');
  try {
    const { payload } = await jwtVerify(token, secret);
    if (!payload.sub || !payload.schoolId || !payload.role) {
      throw new ApiError(401, 'Invalid access token payload.');
    }
    return {
      sub: String(payload.sub),
      schoolId: String(payload.schoolId),
      institutionCode: String(payload.institutionCode ?? ''),
      email: String(payload.email ?? ''),
      fullName: String(payload.fullName ?? ''),
      role: payload.role as Role,
    };
  } catch (err) {
    if (err instanceof ApiError) throw err;
    throw new ApiError(401, 'Invalid or expired access token.');
  }
}

export async function verifyRefreshToken(token: string): Promise<JwtClaims> {
  const secret = getSecretKey('JWT_REFRESH_SECRET', 'dev-refresh-secret-change-me-32chars');
  try {
    const { payload } = await jwtVerify(token, secret);
    if (!payload.sub || !payload.schoolId || !payload.role) {
      throw new ApiError(401, 'Invalid refresh token payload.');
    }
    return {
      sub: String(payload.sub),
      schoolId: String(payload.schoolId),
      institutionCode: String(payload.institutionCode ?? ''),
      email: String(payload.email ?? ''),
      fullName: String(payload.fullName ?? ''),
      role: payload.role as Role,
    };
  } catch (err) {
    if (err instanceof ApiError) throw err;
    throw new ApiError(401, 'Invalid or expired refresh token.');
  }
}

export function extractBearerToken(req: NextRequest): string {
  const header = req.headers.get('authorization');
  if (!header || !header.startsWith('Bearer ')) {
    throw new ApiError(401, 'Missing Bearer authorization token.');
  }
  const token = header.slice('Bearer '.length).trim();
  if (!token) {
    throw new ApiError(401, 'Missing Bearer authorization token.');
  }
  return token;
}

export function assertRole(user: Pick<AuthenticatedUser, 'role'>, allowedRoles?: readonly Role[]) {
  if (allowedRoles && allowedRoles.length > 0 && !allowedRoles.includes(user.role)) {
    throw new ApiError(403, 'You do not have permission to access this resource.');
  }
}

export async function requireAuth(
  req: NextRequest,
  allowedRoles?: readonly Role[],
): Promise<AuthenticatedUser> {
  const token = extractBearerToken(req);
  const claims = await verifyAccessToken(token);

  const user = await prisma.user.findUnique({
    where: { id: claims.sub },
    select: {
      id: true,
      schoolId: true,
      email: true,
      fullName: true,
      role: true,
      isActive: true,
      school: { select: { institutionCode: true } },
    },
  });

  if (!user || !user.isActive || user.schoolId !== claims.schoolId) {
    throw new ApiError(401, 'Session is no longer valid.');
  }

  const authenticated: AuthenticatedUser = {
    userId: user.id,
    schoolId: user.schoolId,
    institutionCode: user.school.institutionCode,
    email: user.email,
    fullName: user.fullName,
    role: user.role,
  };

  assertRole(authenticated, allowedRoles);
  return authenticated;
}
