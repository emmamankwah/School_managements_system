import type { Role } from './types';

export const API_BASE_URL = (
  (import.meta as unknown as { env?: Record<string, string | undefined> }).env?.VITE_API_BASE_URL ||
  'http://localhost:4000/api/v1'
).replace(/\/+$/, '');

export const AUTH_SESSION_KEY = 'edupulse-auth-session-v1';

export function isStrictAuthRequired(): boolean {
  const raw = (import.meta as unknown as { env?: Record<string, string | undefined> }).env
    ?.VITE_REQUIRE_AUTH;
  return String(raw || '').trim().toLowerCase() === 'true';
}

export type BackendRole =
  | 'SUPER_ADMIN'
  | 'HEADMASTER'
  | 'TEACHER'
  | 'STUDENT'
  | 'PARENT'
  | 'BURSAR';

export type SchoolStatus = 'ACTIVE' | 'SUSPENDED' | 'PENDING';

export interface AuthUserSummary {
  id: string;
  email: string;
  fullName: string;
  role: BackendRole;
  schoolId: string;
  institutionCode: string;
  schoolName: string;
  brandColor?: string;
}

export interface AuthSession {
  accessToken: string;
  refreshToken: string;
  user: AuthUserSummary;
}

export interface AuthOtpChallenge {
  requiresOtp: true;
  purpose: OtpPurpose;
  institutionCode: string;
  email: string;
  schoolName?: string;
  delivery: 'smtp' | 'dev-fallback';
  expiresAt?: string;
  resendAfterSec: number;
  message: string;
  devOtpCode?: string;
}

export type AuthLoginResult = AuthSession | AuthOtpChallenge;

export function isAuthOtpChallenge(result: AuthLoginResult): result is AuthOtpChallenge {
  return 'requiresOtp' in result && result.requiresOtp === true;
}

// Keep JWTs strictly in module memory; browser persistence uses HttpOnly cookies on the backend
let inMemoryAccessToken: string | null = null;
let inMemoryRefreshToken: string | null = null;

export class ApiRequestError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly isNetworkError = false,
  ) {
    super(message);
    this.name = 'ApiRequestError';
  }
}

export function backendRoleToUiRole(role: BackendRole | string): Role {
  switch (String(role).toUpperCase()) {
    case 'HEADMASTER':
      return 'Headmaster';
    case 'TEACHER':
      return 'Teacher';
    case 'STUDENT':
      return 'Student';
    case 'PARENT':
      return 'Parent / Guardian';
    case 'BURSAR':
      return 'Bursar';
    default:
      return 'Headmaster';
  }
}

export function uiRoleToBackendRole(role: Role): BackendRole {
  switch (role) {
    case 'Headmaster':
      return 'HEADMASTER';
    case 'Teacher':
      return 'TEACHER';
    case 'Student':
      return 'STUDENT';
    case 'Parent / Guardian':
      return 'PARENT';
    case 'Bursar':
      return 'BURSAR';
  }
}

export function getStoredSession(): AuthSession | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(AUTH_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { user?: AuthUserSummary };
    if (!parsed?.user?.id) {
      return null;
    }
    return {
      accessToken: inMemoryAccessToken ?? '',
      refreshToken: inMemoryRefreshToken ?? '',
      user: parsed.user,
    };
  } catch {
    return null;
  }
}

export function setStoredSession(session: AuthSession | null): void {
  if (!session) {
    inMemoryAccessToken = null;
    inMemoryRefreshToken = null;
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.removeItem(AUTH_SESSION_KEY);
      }
    } catch {
      // Ignore storage quota / privacy restrictions
    }
    return;
  }

  inMemoryAccessToken = session.accessToken || inMemoryAccessToken;
  inMemoryRefreshToken = session.refreshToken || inMemoryRefreshToken;

  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    // Only store non-sensitive user profile hint in localStorage; never persist raw JWTs
    window.localStorage.setItem(AUTH_SESSION_KEY, JSON.stringify({ user: session.user }));
  } catch {
    // Ignore storage quota / privacy restrictions
  }
}

let refreshPromise: Promise<AuthSession | null> | null = null;
const authExpiredListeners = new Set<() => void>();

export function subscribeAuthExpired(listener: () => void): () => void {
  authExpiredListeners.add(listener);
  return () => {
    authExpiredListeners.delete(listener);
  };
}

function notifyAuthExpired(): void {
  for (const listener of authExpiredListeners) {
    listener();
  }
}

async function refreshAccessToken(session: AuthSession): Promise<AuthSession | null> {
  if (refreshPromise) return refreshPromise;

  refreshPromise = (async () => {
    try {
      const body = session.refreshToken
        ? JSON.stringify({ refreshToken: session.refreshToken })
        : JSON.stringify({});
      const response = await fetch(`${API_BASE_URL}/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body,
      });
      if (!response.ok) {
        setStoredSession(null);
        notifyAuthExpired();
        return null;
      }
      const tokens = (await response.json()) as { accessToken: string; refreshToken: string };
      const latest = getStoredSession() ?? session;
      const updated: AuthSession = {
        ...latest,
        accessToken: tokens.accessToken,
        refreshToken: tokens.refreshToken,
      };
      setStoredSession(updated);
      return updated;
    } catch {
      return null;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit & { skipAuth?: boolean } = {},
): Promise<T> {
  const { skipAuth = false, headers: customHeaders, ...rest } = options;
  const session = skipAuth ? null : getStoredSession();

  const buildHeaders = (token?: string): HeadersInit => ({
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(customHeaders as Record<string, string> | undefined),
  });

  const url = `${API_BASE_URL}${path.startsWith('/') ? path : `/${path}`}`;

  let response: Response;
  try {
    response = await fetch(url, {
      ...rest,
      credentials: 'include',
      headers: buildHeaders(session?.accessToken || undefined),
    });
  } catch (err) {
    throw new ApiRequestError(
      0,
      err instanceof Error ? err.message : 'Unable to reach backend API server.',
      true,
    );
  }

  // Attempt one automatic token refresh on 401 when we have an active session (cookie or memory)
  if (response.status === 401 && session && !skipAuth) {
    const refreshed = await refreshAccessToken(session);
    if (refreshed) {
      response = await fetch(url, {
        ...rest,
        credentials: 'include',
        headers: buildHeaders(refreshed.accessToken || undefined),
      });
    }
  }

  const contentType = response.headers.get('content-type') || '';
  const payload = contentType.includes('application/json')
    ? await response.json().catch(() => null)
    : await response.text().catch(() => null);

  if (!response.ok) {
    const message =
      (payload && typeof payload === 'object' && 'error' in payload && String(payload.error)) ||
      `Request failed with status ${response.status}`;
    throw new ApiRequestError(response.status, message, false);
  }

  return payload as T;
}

export async function loginWithBackend(input: {
  institutionCode: string;
  email: string;
  password: string;
}): Promise<AuthLoginResult> {
  const data = await apiFetch<AuthLoginResult>('/auth/login', {
    method: 'POST',
    skipAuth: true,
    body: JSON.stringify(input),
  });
  if (!isAuthOtpChallenge(data)) {
    setStoredSession(data);
  }
  return data;
}

export interface RegisterSchoolInput {
  schoolName: string;
  institutionCode: string;
  location: string;
  contactPhone: string;
  headmasterName: string;
  email: string;
  password: string;
  motto?: string;
}

export async function registerSchoolWithBackend(
  input: RegisterSchoolInput,
): Promise<AuthLoginResult> {
  const data = await apiFetch<AuthLoginResult>('/auth/register-school', {
    method: 'POST',
    skipAuth: true,
    body: JSON.stringify(input),
  });
  if (!isAuthOtpChallenge(data)) {
    setStoredSession(data);
  }
  return data;
}

export interface ForgotPasswordResponse {
  ok: boolean;
  message: string;
  devResetToken?: string;
  expiresAt?: string;
}

export async function requestPasswordReset(input: {
  institutionCode: string;
  email: string;
}): Promise<ForgotPasswordResponse> {
  return apiFetch<ForgotPasswordResponse>('/auth/forgot-password', {
    method: 'POST',
    skipAuth: true,
    body: JSON.stringify(input),
  });
}

export async function resetPasswordWithToken(input: {
  token: string;
  newPassword: string;
}): Promise<{ ok: boolean; message: string }> {
  return apiFetch<{ ok: boolean; message: string }>('/auth/reset-password', {
    method: 'POST',
    skipAuth: true,
    body: JSON.stringify(input),
  });
}

export type OtpPurpose = 'LOGIN' | 'EMAIL_VERIFICATION' | 'PASSWORD_RESET';

export interface RequestOtpResponse {
  ok: boolean;
  purpose: OtpPurpose;
  message: string;
  delivery: 'smtp' | 'dev-fallback';
  expiresAt?: string;
  resendAfterSec: number;
  devOtpCode?: string;
}

export interface VerifyOtpResponse {
  ok: boolean;
  purpose: OtpPurpose;
  accessToken?: string;
  refreshToken?: string;
  user?: AuthUserSummary;
  resetToken?: string;
  expiresAt?: string;
  message?: string;
}

export async function requestEmailOtp(input: {
  institutionCode: string;
  email: string;
  purpose?: OtpPurpose;
}): Promise<RequestOtpResponse> {
  return apiFetch<RequestOtpResponse>('/auth/otp/request', {
    method: 'POST',
    skipAuth: true,
    body: JSON.stringify({
      institutionCode: input.institutionCode,
      email: input.email,
      purpose: input.purpose ?? 'LOGIN',
    }),
  });
}

export async function verifyEmailOtp(input: {
  institutionCode: string;
  email: string;
  code: string;
  purpose?: OtpPurpose;
}): Promise<VerifyOtpResponse> {
  const data = await apiFetch<VerifyOtpResponse>('/auth/otp/verify', {
    method: 'POST',
    skipAuth: true,
    body: JSON.stringify({
      institutionCode: input.institutionCode,
      email: input.email,
      code: input.code,
      purpose: input.purpose ?? 'LOGIN',
    }),
  });

  if (data.user && data.accessToken && data.refreshToken) {
    setStoredSession({
      accessToken: data.accessToken,
      refreshToken: data.refreshToken,
      user: data.user,
    });
  }
  return data;
}

export async function changePasswordWithBackend(input: {
  currentPassword: string;
  newPassword: string;
}): Promise<{ ok: boolean; accessToken: string; refreshToken: string }> {
  const res = await apiFetch<{ ok: boolean; accessToken: string; refreshToken: string }>(
    '/auth/change-password',
    {
      method: 'POST',
      body: JSON.stringify(input),
    },
  );
  const latest = getStoredSession();
  if (latest && res.accessToken && res.refreshToken) {
    setStoredSession({
      ...latest,
      accessToken: res.accessToken,
      refreshToken: res.refreshToken,
    });
  }
  return res;
}

export interface ManagedUser {
  id: string;
  schoolId: string;
  email: string;
  fullName: string;
  phone: string | null;
  role: BackendRole;
  isActive: boolean;
  lastLoginAt: string | null;
  createdAt: string;
  studentProfile?: { id: string; studentCode: string; fullName: string; className: string } | null;
  teacherProfile?: {
    id: string;
    teacherCode: string;
    fullName: string;
    subject: string;
    className: string;
  } | null;
  guardianLinks?: Array<{
    studentId: string;
    relationship: string;
    student: { id: string; studentCode: string; fullName: string; className: string };
  }>;
}

export interface CreateManagedUserInput {
  email: string;
  fullName: string;
  phone?: string;
  role: BackendRole;
  password: string;
  isActive?: boolean;
}

export interface UpdateManagedUserInput {
  fullName?: string;
  phone?: string | null;
  role?: BackendRole;
  isActive?: boolean;
  password?: string;
}

export async function fetchManagedUsers(params?: {
  search?: string;
  role?: string;
  status?: string;
  page?: number;
  pageSize?: number;
}): Promise<{ data: ManagedUser[]; meta: { page: number; pageSize: number; total: number; totalPages: number } }> {
  const qs = new URLSearchParams();
  if (params?.search) qs.set('search', params.search);
  if (params?.role) qs.set('role', params.role);
  if (params?.status) qs.set('status', params.status);
  if (params?.page) qs.set('page', String(params.page));
  if (params?.pageSize) qs.set('pageSize', String(params.pageSize));
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return apiFetch(`/users${suffix}`);
}

export async function createManagedUser(input: CreateManagedUserInput): Promise<ManagedUser> {
  return apiFetch<ManagedUser>('/users', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function updateManagedUser(
  id: string,
  input: UpdateManagedUserInput,
): Promise<ManagedUser> {
  return apiFetch<ManagedUser>(`/users/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}

export async function deleteManagedUser(id: string): Promise<{ deleted: boolean; id: string }> {
  return apiFetch(`/users/${id}`, { method: 'DELETE' });
}

export interface AdminSchoolSummary {
  id: string;
  institutionCode: string;
  schoolName: string;
  location: string;
  motto?: string;
  contactEmail: string;
  contactPhone: string;
  headmasterName: string;
  bursarName?: string;
  brandColor: string;
  status: SchoolStatus;
  suspendedReason: string | null;
  createdAt: string;
  updatedAt?: string;
  _count: {
    users: number;
    students: number;
    teachers: number;
    feeInvoices?: number;
    payments?: number;
  };
}

export interface AdminUserSummary {
  id: string;
  schoolId: string;
  email: string;
  fullName: string;
  phone: string | null;
  role: BackendRole;
  isActive: boolean;
  emailVerifiedAt: string | null;
  lastLoginAt: string | null;
  createdAt: string;
  school: {
    id: string;
    schoolName: string;
    institutionCode: string;
    status: SchoolStatus;
  };
}

export interface AdminOverview {
  schools: {
    total: number;
    active: number;
    suspended: number;
    pending: number;
  };
  users: {
    total: number;
    active: number;
    verified: number;
    byRole: Record<string, number>;
  };
  students: number;
  teachers: number;
  finance: {
    totalBilledPesewas: number;
    totalCollectedPesewas: number;
    totalOutstandingPesewas: number;
    successfulPaymentsCount: number;
  };
  recentSchools: Array<{
    id: string;
    institutionCode: string;
    schoolName: string;
    location: string;
    status: SchoolStatus;
    contactEmail: string;
    headmasterName: string;
    createdAt: string;
    _count: { users: number; students: number; teachers: number };
  }>;
  recentAudits: Array<{
    id: string;
    createdAt: string;
    actorName: string;
    actorRole: BackendRole;
    section: string | null;
    summary: string;
    school: { id: string; schoolName: string; institutionCode: string };
  }>;
}

export async function fetchAdminOverview(): Promise<AdminOverview> {
  return apiFetch<AdminOverview>('/admin/overview');
}

export async function fetchAdminSchools(params?: {
  search?: string;
  status?: string;
  page?: number;
  pageSize?: number;
}): Promise<{
  data: AdminSchoolSummary[];
  meta: { page: number; pageSize: number; total: number; totalPages: number };
}> {
  const qs = new URLSearchParams();
  if (params?.search) qs.set('search', params.search);
  if (params?.status) qs.set('status', params.status);
  if (params?.page) qs.set('page', String(params.page));
  if (params?.pageSize) qs.set('pageSize', String(params.pageSize));
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return apiFetch(`/admin/schools${suffix}`);
}

export async function createAdminSchool(
  input: RegisterSchoolInput & { status?: SchoolStatus },
): Promise<AdminSchoolSummary> {
  return apiFetch<AdminSchoolSummary>('/admin/schools', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function updateAdminSchool(
  id: string,
  input: {
    schoolName?: string;
    location?: string;
    contactEmail?: string;
    contactPhone?: string;
    headmasterName?: string;
    bursarName?: string;
    brandColor?: string;
    status?: SchoolStatus;
    suspendedReason?: string | null;
  },
): Promise<AdminSchoolSummary> {
  return apiFetch<AdminSchoolSummary>(`/admin/schools/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}

export async function deleteAdminSchool(id: string): Promise<{ deleted: boolean; id: string }> {
  return apiFetch(`/admin/schools/${id}`, { method: 'DELETE' });
}

export async function fetchAdminUsers(params?: {
  search?: string;
  role?: string;
  status?: string;
  schoolId?: string;
  page?: number;
  pageSize?: number;
}): Promise<{
  data: AdminUserSummary[];
  meta: { page: number; pageSize: number; total: number; totalPages: number };
}> {
  const qs = new URLSearchParams();
  if (params?.search) qs.set('search', params.search);
  if (params?.role) qs.set('role', params.role);
  if (params?.status) qs.set('status', params.status);
  if (params?.schoolId) qs.set('schoolId', params.schoolId);
  if (params?.page) qs.set('page', String(params.page));
  if (params?.pageSize) qs.set('pageSize', String(params.pageSize));
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return apiFetch(`/admin/users${suffix}`);
}

export async function updateAdminUser(
  id: string,
  input: {
    fullName?: string;
    phone?: string | null;
    role?: BackendRole;
    isActive?: boolean;
    password?: string;
  },
): Promise<AdminUserSummary> {
  return apiFetch<AdminUserSummary>(`/admin/users/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}

export async function logoutFromBackend(): Promise<void> {
  const session = getStoredSession();
  if (session) {
    try {
      await apiFetch('/auth/logout', { method: 'POST' });
    } catch {
      // Clear local session even if server is unreachable
    }
  }
  setStoredSession(null);
}

export async function fetchCurrentUser(): Promise<AuthUserSummary | null> {
  const session = getStoredSession();
  if (!session) return null;
  try {
    const me = await apiFetch<{
      id: string;
      email: string;
      fullName: string;
      role: BackendRole;
      school: {
        id: string;
        institutionCode: string;
        schoolName: string;
        brandColor?: string;
      };
    }>('/auth/me');

    const updatedUser: AuthUserSummary = {
      id: me.id,
      email: me.email,
      fullName: me.fullName,
      role: me.role,
      schoolId: me.school.id,
      institutionCode: me.school.institutionCode,
      schoolName: me.school.schoolName,
      brandColor: me.school.brandColor,
    };
    // Re-read stored session so rotated tokens from an automatic refresh are never overwritten
    const latestSession = getStoredSession();
    if (latestSession) {
      setStoredSession({ ...latestSession, user: updatedUser });
    }
    return updatedUser;
  } catch (err) {
    if (err instanceof ApiRequestError && err.status === 401) {
      setStoredSession(null);
      return null;
    }
    return session.user;
  }
}
