import crypto from 'node:crypto';
import { Role, SchoolStatus } from '@prisma/client';
import { SignJWT, jwtVerify } from 'jose';
import type { NextRequest, NextResponse } from 'next/server';
import { ApiError } from './http';
import { prisma } from './prisma';

export const ACCESS_COOKIE_NAME = 'edupulse_access_token';
export const REFRESH_COOKIE_NAME = 'edupulse_refresh_token';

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
  jti?: string;
}

export const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate',
  Pragma: 'no-cache',
} as const;

const DEV_ACCESS_FALLBACK = 'dev-access-secret-change-me-32chars';
const DEV_REFRESH_FALLBACK = 'dev-refresh-secret-change-me-32chars';

function getRawSecret(envVar: 'JWT_ACCESS_SECRET' | 'JWT_REFRESH_SECRET', fallback: string): string {
  const configured = process.env[envVar]?.trim();
  if (process.env.NODE_ENV === 'production') {
    if (!configured || configured.length < 32 || configured.startsWith('change-me')) {
      throw new Error(`${envVar} must be set to a strong secret (>= 32 chars) in production.`);
    }
    return configured;
  }
  return configured || fallback;
}

function getSecretKey(envVar: 'JWT_ACCESS_SECRET' | 'JWT_REFRESH_SECRET', fallback: string): Uint8Array {
  return new TextEncoder().encode(getRawSecret(envVar, fallback));
}

/**
 * Computes a full-length HMAC-SHA256 digest of a refresh token.
 * Avoids bcrypt's 72-byte truncation limit which otherwise breaks JWT rotation verification.
 */
export function hashRefreshToken(token: string): string {
  const secret = getRawSecret('JWT_REFRESH_SECRET', DEV_REFRESH_FALLBACK);
  return crypto.createHmac('sha256', secret).update(token).digest('hex');
}

export function verifyRefreshTokenHash(token: string, storedHash: string): boolean {
  const expected = hashRefreshToken(token);
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(storedHash, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function generatePasswordResetToken(): string {
  return crypto.randomBytes(32).toString('hex');
}

export function hashPasswordResetToken(token: string): string {
  const secret = getRawSecret('JWT_REFRESH_SECRET', DEV_REFRESH_FALLBACK);
  return crypto.createHmac('sha256', secret).update(`password-reset:${token}`).digest('hex');
}

export function verifyPasswordResetTokenHash(token: string, storedHash: string): boolean {
  const expected = hashPasswordResetToken(token);
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(storedHash, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function generateOtpCode(): string {
  return crypto.randomInt(0, 1_000_000).toString().padStart(6, '0');
}

export function hashOtpCode(userId: string, purpose: string, code: string): string {
  const secret = getRawSecret('JWT_REFRESH_SECRET', DEV_REFRESH_FALLBACK);
  return crypto
    .createHmac('sha256', secret)
    .update(`email-otp:${purpose}:${userId}:${code.trim()}`)
    .digest('hex');
}

export function verifyOtpCodeHash(
  userId: string,
  purpose: string,
  code: string,
  storedHash: string,
): boolean {
  const expected = hashOtpCode(userId, purpose, code);
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(storedHash, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export async function issueTokenPair(claims: JwtClaims) {
  const accessSecret = getSecretKey('JWT_ACCESS_SECRET', DEV_ACCESS_FALLBACK);
  const refreshSecret = getSecretKey('JWT_REFRESH_SECRET', DEV_REFRESH_FALLBACK);
  const accessExp = process.env.JWT_ACCESS_EXPIRES_IN || '15m';
  const refreshExp = process.env.JWT_REFRESH_EXPIRES_IN || '7d';

  const [accessToken, refreshToken] = await Promise.all([
    new SignJWT({
      schoolId: claims.schoolId,
      institutionCode: claims.institutionCode,
      email: claims.email,
      fullName: claims.fullName,
      role: claims.role,
      tokenType: 'access',
    })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(claims.sub)
      .setJti(crypto.randomUUID())
      .setIssuedAt()
      .setExpirationTime(accessExp)
      .sign(accessSecret),
    new SignJWT({
      schoolId: claims.schoolId,
      institutionCode: claims.institutionCode,
      email: claims.email,
      fullName: claims.fullName,
      role: claims.role,
      tokenType: 'refresh',
    })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(claims.sub)
      .setJti(crypto.randomUUID())
      .setIssuedAt()
      .setExpirationTime(refreshExp)
      .sign(refreshSecret),
  ]);

  return { accessToken, refreshToken };
}

export async function verifyAccessToken(token: string): Promise<JwtClaims> {
  const secret = getSecretKey('JWT_ACCESS_SECRET', DEV_ACCESS_FALLBACK);
  try {
    const { payload } = await jwtVerify(token, secret, { algorithms: ['HS256'] });
    if (!payload.sub || !payload.schoolId || !payload.role || payload.tokenType !== 'access') {
      throw new ApiError(401, 'Invalid access token payload.');
    }
    return {
      sub: String(payload.sub),
      schoolId: String(payload.schoolId),
      institutionCode: String(payload.institutionCode ?? ''),
      email: String(payload.email ?? ''),
      fullName: String(payload.fullName ?? ''),
      role: payload.role as Role,
      jti: payload.jti ? String(payload.jti) : undefined,
    };
  } catch (err) {
    if (err instanceof ApiError) throw err;
    throw new ApiError(401, 'Invalid or expired access token.');
  }
}

export async function verifyRefreshToken(token: string): Promise<JwtClaims> {
  const secret = getSecretKey('JWT_REFRESH_SECRET', DEV_REFRESH_FALLBACK);
  try {
    const { payload } = await jwtVerify(token, secret, { algorithms: ['HS256'] });
    if (!payload.sub || !payload.schoolId || !payload.role || payload.tokenType !== 'refresh') {
      throw new ApiError(401, 'Invalid refresh token payload.');
    }
    return {
      sub: String(payload.sub),
      schoolId: String(payload.schoolId),
      institutionCode: String(payload.institutionCode ?? ''),
      email: String(payload.email ?? ''),
      fullName: String(payload.fullName ?? ''),
      role: payload.role as Role,
      jti: payload.jti ? String(payload.jti) : undefined,
    };
  } catch (err) {
    if (err instanceof ApiError) throw err;
    throw new ApiError(401, 'Invalid or expired refresh token.');
  }
}

export function setAuthCookies(
  res: NextResponse,
  tokens: { accessToken: string; refreshToken: string },
): void {
  const secure = process.env.NODE_ENV === 'production';
  res.cookies.set(ACCESS_COOKIE_NAME, tokens.accessToken, {
    httpOnly: true,
    sameSite: 'lax',
    secure,
    path: '/api/v1',
    maxAge: 60 * 15, // 15 minutes
  });
  res.cookies.set(REFRESH_COOKIE_NAME, tokens.refreshToken, {
    httpOnly: true,
    sameSite: 'lax',
    secure,
    path: '/api/v1/auth',
    maxAge: 60 * 60 * 24 * 7, // 7 days
  });
}

export function clearAuthCookies(res: NextResponse): void {
  const secure = process.env.NODE_ENV === 'production';
  res.cookies.set(ACCESS_COOKIE_NAME, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure,
    path: '/api/v1',
    maxAge: 0,
  });
  res.cookies.set(REFRESH_COOKIE_NAME, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure,
    path: '/api/v1/auth',
    maxAge: 0,
  });
}

export function extractBearerToken(req: NextRequest): string {
  const header = req.headers.get('authorization');
  if (header && header.startsWith('Bearer ')) {
    const token = header.slice('Bearer '.length).trim();
    if (token) return token;
  }
  const cookieToken = req.cookies.get(ACCESS_COOKIE_NAME)?.value?.trim();
  if (cookieToken) {
    return cookieToken;
  }
  throw new ApiError(401, 'Missing authorization token.');
}

export function extractRefreshToken(req: NextRequest, bodyToken?: string): string {
  const cookieToken = req.cookies.get(REFRESH_COOKIE_NAME)?.value?.trim();
  if (cookieToken) return cookieToken;
  const trimmedBody = bodyToken?.trim();
  if (trimmedBody) return trimmedBody;
  throw new ApiError(401, 'Missing refresh token.');
}

export function assertRole(user: Pick<AuthenticatedUser, 'role'>, allowedRoles?: readonly Role[]) {
  if (allowedRoles && allowedRoles.length > 0 && !allowedRoles.includes(user.role)) {
    throw new ApiError(403, 'You do not have permission to access this resource.');
  }
}

const MAINTENANCE_EXEMPT_PATHS = new Set([
  '/api/v1/auth/logout',
  '/api/v1/auth/refresh',
  '/api/v1/auth/change-password',
]);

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
      refreshTokenHash: true,
      school: {
        select: {
          institutionCode: true,
          status: true,
          settings: { select: { portalMaintenanceLock: true } },
        },
      },
    },
  });

  if (!user || !user.isActive || user.schoolId !== claims.schoolId || !user.refreshTokenHash) {
    throw new ApiError(401, 'Session is no longer valid.');
  }

  if (user.role !== Role.SUPER_ADMIN && user.school.status === SchoolStatus.SUSPENDED) {
    throw new ApiError(
      403,
      'This school workspace has been suspended. Please contact platform support.',
    );
  }

  const isMutating = !['GET', 'HEAD', 'OPTIONS'].includes(req.method.toUpperCase());
  const isPrivileged = user.role === Role.HEADMASTER || user.role === Role.SUPER_ADMIN;
  const pathname = req.nextUrl?.pathname ?? '';
  if (
    isMutating &&
    !isPrivileged &&
    user.school.settings?.portalMaintenanceLock &&
    !MAINTENANCE_EXEMPT_PATHS.has(pathname)
  ) {
    throw new ApiError(
      423,
      'School portal is currently in maintenance lock. Only the Headmaster can make changes.',
    );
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
