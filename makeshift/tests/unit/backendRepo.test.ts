import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AUTH_SESSION_KEY,
  backendRoleToUiRole,
  changePasswordWithBackend,
  createAdminSchool,
  createAssignment,
  createClassroom,
  createManagedUser,
  createSubject,
  createTimetableSlot,
  deleteAdminSchool,
  deleteManagedUser,
  dispatchSchoolNotifications,
  fetchAdminOverview,
  fetchAdminSchools,
  fetchAdminUsers,
  fetchAssignments,
  fetchClassrooms,
  fetchCurrentUser,
  fetchManagedUsers,
  fetchReportCards,
  fetchSubjects,
  fetchTimetable,
  getStoredSession,
  gradeStudentSubmission,
  importCsvToBackend,
  isAuthOtpChallenge,
  loginWithBackend,
  logoutFromBackend,
  promoteStudents,
  registerSchoolWithBackend,
  requestEmailOtp,
  requestPasswordReset,
  resetPasswordWithToken,
  resolveMediaUrl,
  setStoredSession,
  submitBulkAttendance,
  submitBulkResults,
  submitStudentAssignment,
  subscribeAuthExpired,
  updateAdminSchool,
  updateAdminUser,
  updateManagedUser,
  uploadMediaFile,
  verifyEmailOtp,
  type AuthSession,
} from '../../src/apiClient';
import { loadDbFromBackend, saveRecordToBackend, saveSettingsToBackend } from '../../src/backendRepo';
import { DEFAULT_SETTINGS } from '../../src/data';

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? (store.get(key) ?? null) : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('frontend <-> Next.js backend API client & adapter', () => {
  let memoryStorage: Storage;

  beforeEach(() => {
    memoryStorage = createMemoryStorage();
    Object.defineProperty(window, 'localStorage', {
      value: memoryStorage,
      configurable: true,
      writable: true,
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    setStoredSession(null);
    memoryStorage.clear();
  });

  it('maps backend Role enum values to UI Role strings', () => {
    expect(backendRoleToUiRole('HEADMASTER')).toBe('Headmaster');
    expect(backendRoleToUiRole('PARENT')).toBe('Parent / Guardian');
    expect(backendRoleToUiRole('BURSAR')).toBe('Bursar');
  });

  it('enforces 2FA OTP challenge on POST /auth/login, completes via /auth/otp/verify, and clears on logout', async () => {
    const mockSession: AuthSession = {
      accessToken: 'access-1',
      refreshToken: 'refresh-1',
      user: {
        id: 'u-1',
        email: 'headmaster@adom.edupulse.gh',
        fullName: 'Dr. Ama Ofori',
        role: 'HEADMASTER',
        schoolId: 's-1',
        institutionCode: 'adom.edupulse.gh',
        schoolName: 'Adom Academy',
      },
    };

    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      expect(init?.credentials).toBe('include');
      if (url.endsWith('/auth/login')) {
        return jsonResponse({
          requiresOtp: true,
          purpose: 'LOGIN',
          institutionCode: 'adom.edupulse.gh',
          email: 'headmaster@adom.edupulse.gh',
          delivery: 'smtp',
          resendAfterSec: 30,
          message: 'Password verified. Enter your 6-digit OTP.',
        });
      }
      if (url.endsWith('/auth/otp/verify')) return jsonResponse({ ok: true, purpose: 'LOGIN', ...mockSession });
      if (url.endsWith('/auth/logout')) return jsonResponse({ ok: true });
      return jsonResponse({}, 404);
    });

    const loginResult = await loginWithBackend({
      institutionCode: 'adom.edupulse.gh',
      email: 'headmaster@adom.edupulse.gh',
      password: 'EduPulse@2026',
    });

    expect(isAuthOtpChallenge(loginResult)).toBe(true);
    // Session must NOT be stored before OTP verification completes
    expect(getStoredSession()).toBeNull();

    const verified = await verifyEmailOtp({
      institutionCode: 'adom.edupulse.gh',
      email: 'headmaster@adom.edupulse.gh',
      code: '482910',
      purpose: 'LOGIN',
    });

    expect(verified.user?.fullName).toBe('Dr. Ama Ofori');
    expect(getStoredSession()?.accessToken).toBe('access-1');
    // Security: raw JWTs must never be persisted into localStorage (only non-sensitive user hint)
    const persisted = window.localStorage.getItem(AUTH_SESSION_KEY) || '';
    expect(persisted).toContain('headmaster@adom.edupulse.gh');
    expect(persisted).not.toContain('access-1');
    expect(persisted).not.toContain('refresh-1');

    await logoutFromBackend();
    expect(getStoredSession()).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('hydrates EduPulseDb from backend endpoints with pesewa -> GHS conversion and saves mutations back', async () => {
    setStoredSession({
      accessToken: 'access-live',
      refreshToken: 'refresh-live',
      user: {
        id: 'u-1',
        email: 'headmaster@adom.edupulse.gh',
        fullName: 'Dr. Ama Ofori',
        role: 'HEADMASTER',
        schoolId: 's-1',
        institutionCode: 'adom.edupulse.gh',
        schoolName: 'Adom Academy',
      },
    });

    const requests: Array<{ url: string; method: string; body?: string }> = [];

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method || 'GET';
      requests.push({ url, method, body: typeof init?.body === 'string' ? init.body : undefined });

      if (url.includes('/settings/audit')) {
        return jsonResponse({ data: [] });
      }
      if (url.includes('/settings')) {
        if (method === 'PATCH') return jsonResponse({ ok: true });
        return jsonResponse({
          profile: {
            ...DEFAULT_SETTINGS.profile,
            schoolName: 'Adom Academy Live',
          },
          settings: {
            academicYear: '2026/27',
            currentTerm: 'Term 1',
            terms: ['Term 1', 'Term 2', 'Term 3'],
            termStartDate: '2026-09-07T00:00:00.000Z',
            termEndDate: '2026-12-18T00:00:00.000Z',
            caWeight: 40,
            examWeight: 60,
            gradeAThreshold: 80,
            gradeBThreshold: 70,
            gradeCThreshold: 60,
            gradeDThreshold: 50,
            currencyCode: 'GHS',
            defaultTermFeePesewas: 125000,
            paymentGraceDays: 14,
            allowPartPayment: true,
            acceptedChannels: ['MOBILE_MONEY', 'CARD'],
            momoProvider: 'MTN MoMo',
            momoMerchantId: 'MOMO-ADOM-4410',
            invoicePrefix: 'INV',
            receiptPrefix: 'TXN',
            lateFeePenaltyPercent: 5,
            compactMode: false,
            rowsPerPageDefault: 25,
            enableCsvExport: true,
            portalNotice: '',
            smsFeeReminders: true,
            smsAttendanceAlerts: true,
            emailWeeklyDigest: false,
            portalMaintenanceLock: false,
          },
        });
      }
      if (url.includes('/students')) {
        if (method === 'POST') return jsonResponse({ id: 'db-stu-2' }, 201);
        return jsonResponse({
          data: [
            {
              id: 'db-stu-1',
              studentCode: 'EP-2024-001',
              fullName: 'Ama Serwaa Mensah',
              className: 'JHS 2',
              guardianName: 'Kwame Mensah',
              guardianPhone: '024 555 0182',
              status: 'ACTIVE',
            },
          ],
          meta: { page: 1, pageSize: 100, total: 1, totalPages: 1 },
        });
      }
      if (url.includes('/fees')) {
        return jsonResponse({
          data: [
            {
              id: 'db-fee-1',
              invoiceCode: 'INV-091',
              studentId: 'db-stu-1',
              className: 'JHS 2',
              term: 'Term 1',
              amountPesewas: 125000,
              paidPesewas: 100000,
              balancePesewas: 25000,
              status: 'PART_PAID',
              student: { id: 'db-stu-1', studentCode: 'EP-2024-001', fullName: 'Ama Serwaa Mensah' },
            },
          ],
          meta: { page: 1, pageSize: 100, total: 1, totalPages: 1 },
        });
      }
      if (url.includes('/reports/snapshots')) {
        return jsonResponse({ data: [] });
      }
      return jsonResponse({ data: [], meta: { page: 1, pageSize: 100, total: 0, totalPages: 1 } });
    });

    const db = await loadDbFromBackend();
    expect(db.settings.profile.schoolName).toBe('Adom Academy Live');
    expect(db.students[0].id).toBe('EP-2024-001');
    expect(db.fees[0]).toMatchObject({
      id: 'INV-091',
      amount: 'GHS 1,250',
      paid: 'GHS 1,000',
      balance: 'GHS 250',
      status: 'Part-paid',
    });

    await saveRecordToBackend('students', {
      id: 'EP-2026-099',
      name: 'Kweku Ananse',
      class: 'JHS 1',
      guardian: 'Yaw Ananse',
      phone: '024 999 0000',
      attendance: '100%',
      status: 'Active',
    });

    const postReq = requests.find((r) => r.method === 'POST' && r.url.endsWith('/students'));
    expect(postReq).toBeDefined();
    expect(JSON.parse(postReq!.body!)).toMatchObject({
      studentCode: 'EP-2026-099',
      fullName: 'Kweku Ananse',
      className: 'JHS 1',
      status: 'ACTIVE',
    });

    await saveSettingsToBackend(DEFAULT_SETTINGS, 'finance');
    const patchSettings = requests.find((r) => r.method === 'PATCH' && r.url.endsWith('/settings'));
    expect(patchSettings).toBeDefined();
    expect(JSON.parse(patchSettings!.body!).defaultTermFeePesewas).toBe(125000);
  });

  it('preserves rotated tokens during fetchCurrentUser() and notifies listeners when refresh fails', async () => {
    setStoredSession({
      accessToken: 'expired-access',
      refreshToken: 'refresh-v1',
      user: {
        id: 'u-1',
        email: 'headmaster@adom.edupulse.gh',
        fullName: 'Dr. Ama Ofori',
        role: 'HEADMASTER',
        schoolId: 's-1',
        institutionCode: 'adom.edupulse.gh',
        schoolName: 'Adom Academy',
      },
    });

    let meCalls = 0;
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/auth/me')) {
        meCalls += 1;
        if (meCalls === 1) return jsonResponse({ error: 'Expired' }, 401);
        return jsonResponse({
          id: 'u-1',
          email: 'headmaster@adom.edupulse.gh',
          fullName: 'Dr. Ama Ofori Updated',
          role: 'HEADMASTER',
          school: {
            id: 's-1',
            institutionCode: 'adom.edupulse.gh',
            schoolName: 'Adom Academy',
          },
        });
      }
      if (url.endsWith('/auth/refresh')) {
        return jsonResponse({ accessToken: 'fresh-access-v2', refreshToken: 'fresh-refresh-v2' });
      }
      return jsonResponse({}, 404);
    });

    const user = await fetchCurrentUser();
    expect(user?.fullName).toBe('Dr. Ama Ofori Updated');
    // Crucial: rotated tokens must NOT be overwritten by the stale pre-refresh session!
    expect(getStoredSession()?.accessToken).toBe('fresh-access-v2');
    expect(getStoredSession()?.refreshToken).toBe('fresh-refresh-v2');

    // Now simulate failed refresh -> notifies authExpired listeners and clears session
    const expiredSpy = vi.fn();
    const unsub = subscribeAuthExpired(expiredSpy);
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(jsonResponse({ error: 'Revoked' }, 401));

    const result = await fetchCurrentUser();
    expect(result).toBeNull();
    expect(getStoredSession()).toBeNull();
    expect(expiredSpy).toHaveBeenCalledTimes(1);
    unsub();
  });

  it('registers a new school and performs Headmaster user CRUD via /users', async () => {
    const mockRegSession: AuthSession = {
      accessToken: 'reg-access',
      refreshToken: 'reg-refresh',
      user: {
        id: 'u-head',
        email: 'head@ridgeway.gh',
        fullName: 'Dr. Kojo Mensah',
        role: 'HEADMASTER',
        schoolId: 's-ridgeway',
        institutionCode: 'ridgeway.edupulse.gh',
        schoolName: 'Ridgeway Academy',
      },
    };

    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method || 'GET';
      if (url.endsWith('/auth/register-school') && method === 'POST') {
        return jsonResponse(
          {
            requiresOtp: true,
            purpose: 'EMAIL_VERIFICATION',
            institutionCode: 'ridgeway.edupulse.gh',
            email: 'head@ridgeway.gh',
            delivery: 'smtp',
            resendAfterSec: 30,
            message: 'Verify your email with the 6-digit OTP.',
          },
          201,
        );
      }
      if (url.endsWith('/auth/otp/verify') && method === 'POST') {
        return jsonResponse({ ok: true, purpose: 'EMAIL_VERIFICATION', ...mockRegSession });
      }
      if (url.includes('/users') && method === 'GET') {
        return jsonResponse({
          data: [
            {
              id: 'u-head',
              schoolId: 's-ridgeway',
              email: 'head@ridgeway.gh',
              fullName: 'Dr. Kojo Mensah',
              phone: '024 555 0100',
              role: 'HEADMASTER',
              isActive: true,
              lastLoginAt: null,
              createdAt: '2026-12-23T00:00:00.000Z',
            },
          ],
          meta: { page: 1, pageSize: 100, total: 1, totalPages: 1 },
        });
      }
      if (url.endsWith('/users') && method === 'POST') {
        return jsonResponse(
          {
            id: 'u-bursar',
            schoolId: 's-ridgeway',
            email: 'bursar@ridgeway.gh',
            fullName: 'Efua Mensah',
            phone: null,
            role: 'BURSAR',
            isActive: true,
            lastLoginAt: null,
            createdAt: '2026-12-23T00:00:00.000Z',
          },
          201,
        );
      }
      if (url.endsWith('/users/u-bursar') && method === 'PATCH') {
        return jsonResponse({
          id: 'u-bursar',
          schoolId: 's-ridgeway',
          email: 'bursar@ridgeway.gh',
          fullName: 'Efua Mensah',
          phone: null,
          role: 'BURSAR',
          isActive: false,
          lastLoginAt: null,
          createdAt: '2026-12-23T00:00:00.000Z',
        });
      }
      if (url.endsWith('/users/u-bursar') && method === 'DELETE') {
        return jsonResponse({ deleted: true, id: 'u-bursar' });
      }
      return jsonResponse({}, 404);
    });

    const regResult = await registerSchoolWithBackend({
      schoolName: 'Ridgeway Academy',
      institutionCode: 'ridgeway.edupulse.gh',
      location: 'Accra, Ghana',
      contactPhone: '024 555 0100',
      headmasterName: 'Dr. Kojo Mensah',
      email: 'head@ridgeway.gh',
      password: 'StrongPassword@2026',
    });
    expect(isAuthOtpChallenge(regResult)).toBe(true);
    expect(getStoredSession()).toBeNull();

    const verifiedReg = await verifyEmailOtp({
      institutionCode: 'ridgeway.edupulse.gh',
      email: 'head@ridgeway.gh',
      code: '654321',
      purpose: 'EMAIL_VERIFICATION',
    });
    expect(verifiedReg.user?.schoolName).toBe('Ridgeway Academy');
    expect(getStoredSession()?.accessToken).toBe('reg-access');

    const listed = await fetchManagedUsers({ role: 'HEADMASTER' });
    expect(listed.data).toHaveLength(1);

    const created = await createManagedUser({
      email: 'bursar@ridgeway.gh',
      fullName: 'Efua Mensah',
      role: 'BURSAR',
      password: 'StrongPassword@2026',
    });
    expect(created.id).toBe('u-bursar');

    const deactivated = await updateManagedUser('u-bursar', { isActive: false });
    expect(deactivated.isActive).toBe(false);

    const deleted = await deleteManagedUser('u-bursar');
    expect(deleted.deleted).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(6);
  });

  it('requests and completes password reset flow', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.endsWith('/auth/forgot-password') && init?.method === 'POST') {
        return jsonResponse({
          ok: true,
          message: 'Reset token issued.',
          devResetToken: 'a'.repeat(64),
        });
      }
      if (url.endsWith('/auth/reset-password') && init?.method === 'POST') {
        return jsonResponse({
          ok: true,
          message: 'Password has been reset.',
        });
      }
      return jsonResponse({}, 404);
    });

    const forgot = await requestPasswordReset({
      institutionCode: 'adom.edupulse.gh',
      email: 'headmaster@adom.edupulse.gh',
    });
    expect(forgot.ok).toBe(true);
    expect(forgot.devResetToken).toHaveLength(64);

    const reset = await resetPasswordWithToken({
      token: forgot.devResetToken!,
      newPassword: 'UpdatedPassword@2026',
    });
    expect(reset.ok).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('changes password and rotates stored session tokens', async () => {
    setStoredSession({
      accessToken: 'old-access',
      refreshToken: 'old-refresh',
      user: {
        id: 'u-1',
        email: 'headmaster@adom.edupulse.gh',
        fullName: 'Dr. Ama Ofori',
        role: 'HEADMASTER',
        schoolId: 's-1',
        institutionCode: 'adom.edupulse.gh',
        schoolName: 'Adom Academy',
      },
    });

    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      jsonResponse({
        ok: true,
        accessToken: 'rotated-access-pw',
        refreshToken: 'rotated-refresh-pw',
      }),
    );

    const res = await changePasswordWithBackend({
      currentPassword: 'EduPulse@2026',
      newPassword: 'NewSecurePassword@2026',
    });
    expect(res.ok).toBe(true);
    expect(getStoredSession()?.accessToken).toBe('rotated-access-pw');
    expect(getStoredSession()?.refreshToken).toBe('rotated-refresh-pw');
  });

  it('requests and verifies email OTP for both LOGIN and PASSWORD_RESET flows', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      expect(init?.credentials).toBe('include');
      if (url.endsWith('/auth/otp/request')) {
        const body = JSON.parse(String(init?.body || '{}'));
        return jsonResponse({
          ok: true,
          purpose: body.purpose,
          message: 'Verification code sent.',
          delivery: 'smtp',
          expiresAt: '2026-12-23T02:10:00.000Z',
          resendAfterSec: 30,
        });
      }
      if (url.endsWith('/auth/otp/verify')) {
        const body = JSON.parse(String(init?.body || '{}'));
        if (body.purpose === 'PASSWORD_RESET') {
          return jsonResponse({
            ok: true,
            purpose: 'PASSWORD_RESET',
            resetToken: 'r'.repeat(64),
            message: 'Code verified.',
          });
        }
        return jsonResponse({
          ok: true,
          purpose: 'LOGIN',
          accessToken: 'otp-access-1',
          refreshToken: 'otp-refresh-1',
          user: {
            id: 'u-otp',
            email: 'headmaster@adom.edupulse.gh',
            fullName: 'Dr. Ama Ofori',
            role: 'HEADMASTER',
            schoolId: 's-1',
            institutionCode: 'adom.edupulse.gh',
            schoolName: 'Adom Academy',
          },
        });
      }
      return jsonResponse({}, 404);
    });

    const reqRes = await requestEmailOtp({
      institutionCode: 'adom.edupulse.gh',
      email: 'headmaster@adom.edupulse.gh',
      purpose: 'LOGIN',
    });
    expect(reqRes.ok).toBe(true);
    expect(reqRes.delivery).toBe('smtp');

    const verifyLogin = await verifyEmailOtp({
      institutionCode: 'adom.edupulse.gh',
      email: 'headmaster@adom.edupulse.gh',
      code: '482910',
      purpose: 'LOGIN',
    });
    expect(verifyLogin.user?.email).toBe('headmaster@adom.edupulse.gh');
    expect(getStoredSession()?.accessToken).toBe('otp-access-1');
    // Raw JWTs must never be stored in localStorage
    const persisted = window.localStorage.getItem(AUTH_SESSION_KEY) || '';
    expect(persisted).not.toContain('otp-access-1');
    expect(persisted).not.toContain('otp-refresh-1');

    const verifyReset = await verifyEmailOtp({
      institutionCode: 'adom.edupulse.gh',
      email: 'headmaster@adom.edupulse.gh',
      code: '123456',
      purpose: 'PASSWORD_RESET',
    });
    expect(verifyReset.resetToken).toHaveLength(64);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('calls Super-Admin overview, school governance, and cross-tenant user endpoints', async () => {
    setStoredSession({
      accessToken: 'super-access',
      refreshToken: 'super-refresh',
      user: {
        id: 'u-super',
        email: 'superadmin@edupulse.gh',
        fullName: 'EduPulse Super Admin',
        role: 'SUPER_ADMIN',
        schoolId: 's-hq',
        institutionCode: 'platform.edupulse.gh',
        schoolName: 'EduPulse Platform HQ',
      },
    });

    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method || 'GET';
      if (url.endsWith('/admin/overview')) {
        return jsonResponse({
          schools: { total: 2, active: 1, suspended: 1, pending: 0 },
          users: { total: 10, active: 9, verified: 10, byRole: { HEADMASTER: 2 } },
          students: 50,
          teachers: 12,
          finance: {
            totalBilledPesewas: 500000,
            totalCollectedPesewas: 400000,
            totalOutstandingPesewas: 100000,
            successfulPaymentsCount: 4,
          },
          recentSchools: [],
          recentAudits: [],
        });
      }
      if (url.includes('/admin/schools') && method === 'GET') {
        return jsonResponse({ data: [], meta: { page: 1, pageSize: 100, total: 0, totalPages: 1 } });
      }
      if (url.endsWith('/admin/schools') && method === 'POST') {
        return jsonResponse({ id: 'sch-new', schoolName: 'New School', status: 'ACTIVE' }, 201);
      }
      if (url.endsWith('/admin/schools/sch-new') && method === 'PATCH') {
        return jsonResponse({ id: 'sch-new', schoolName: 'New School', status: 'SUSPENDED' });
      }
      if (url.endsWith('/admin/schools/sch-new') && method === 'DELETE') {
        return jsonResponse({ deleted: true, id: 'sch-new' });
      }
      if (url.includes('/admin/users') && method === 'GET') {
        return jsonResponse({ data: [], meta: { page: 1, pageSize: 100, total: 0, totalPages: 1 } });
      }
      if (url.endsWith('/admin/users/u-2') && method === 'PATCH') {
        return jsonResponse({ id: 'u-2', isActive: false });
      }
      return jsonResponse({}, 404);
    });

    const overview = await fetchAdminOverview();
    expect(overview.schools.total).toBe(2);

    await fetchAdminSchools({ status: 'ACTIVE' });
    const created = await createAdminSchool({
      schoolName: 'New School',
      institutionCode: 'new.edupulse.gh',
      location: 'Accra',
      contactPhone: '024 000 0000',
      headmasterName: 'Dr. Test',
      email: 'head@new.edupulse.gh',
      password: 'StrongPassword@2026',
    });
    expect(created.id).toBe('sch-new');

    const suspended = await updateAdminSchool('sch-new', { status: 'SUSPENDED' });
    expect(suspended.status).toBe('SUSPENDED');

    await fetchAdminUsers({ role: 'HEADMASTER' });
    const deactivated = await updateAdminUser('u-2', { isActive: false });
    expect(deactivated.isActive).toBe(false);

    const deleted = await deleteAdminSchool('sch-new');
    expect(deleted.deleted).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(7);
  });

  it('calls Academics classes, timetable, bulk roll-call/gradebook, report cards, promotion, and assignments endpoints', async () => {
    setStoredSession({
      accessToken: 'hm-access',
      refreshToken: 'hm-refresh',
      user: {
        id: 'u-1',
        email: 'headmaster@adom.edupulse.gh',
        fullName: 'Dr. Ama Ofori',
        role: 'HEADMASTER',
        schoolId: 's-1',
        institutionCode: 'adom.edupulse.gh',
        schoolName: 'Adom Academy',
      },
    });

    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method || 'GET';
      if (url.endsWith('/academics/classes') && method === 'GET') return jsonResponse({ data: [] });
      if (url.endsWith('/academics/classes') && method === 'POST') return jsonResponse({ id: 'cls-1', name: 'JHS 2' }, 201);
      if (url.endsWith('/academics/subjects') && method === 'GET') return jsonResponse({ data: [] });
      if (url.endsWith('/academics/subjects') && method === 'POST') return jsonResponse({ id: 'sub-1', code: 'MTH' }, 201);
      if (url.includes('/academics/timetable') && method === 'GET') return jsonResponse({ data: [] });
      if (url.endsWith('/academics/timetable') && method === 'POST') return jsonResponse({ id: 'tt-1' }, 201);
      if (url.endsWith('/attendance/bulk') && method === 'POST') return jsonResponse({ ok: true, savedCount: 2 });
      if (url.endsWith('/results/bulk') && method === 'POST') return jsonResponse({ ok: true, savedCount: 2 });
      if (url.includes('/academics/report-cards')) return jsonResponse({ term: 'Term 1', data: [] });
      if (url.endsWith('/academics/promote') && method === 'POST') return jsonResponse({ ok: true, affectedCount: 2, summary: 'Promoted 2' });
      if (url.includes('/academics/assignments') && !url.includes('/submissions') && method === 'GET') return jsonResponse({ data: [] });
      if (url.endsWith('/academics/assignments') && method === 'POST') return jsonResponse({ id: 'asg-1', title: 'HW 1' }, 201);
      if (url.endsWith('/academics/assignments/asg-1/submissions') && method === 'POST') {
        return jsonResponse({ id: 'subm-1', status: 'GRADED', score: 18 }, 201);
      }
      return jsonResponse({}, 404);
    });

    await fetchClassrooms();
    await createClassroom({ name: 'JHS 2' });
    await fetchSubjects();
    await createSubject({ code: 'MTH', name: 'Mathematics' });
    await fetchTimetable('JHS 2');
    await createTimetableSlot({
      className: 'JHS 2',
      dayOfWeek: 'MONDAY',
      startTime: '08:00',
      endTime: '09:00',
      subjectName: 'Mathematics',
    });
    const att = await submitBulkAttendance({
      className: 'JHS 2',
      date: '2026-12-23',
      entries: [{ studentId: 'EP-2024-001', status: 'PRESENT' }],
    });
    expect(att.savedCount).toBe(2);

    const res = await submitBulkResults({
      className: 'JHS 2',
      subject: 'Mathematics',
      entries: [{ studentId: 'EP-2024-001', caScore: 34, examScore: 55 }],
    });
    expect(res.savedCount).toBe(2);

    await fetchReportCards({ term: 'Term 1' });
    const promo = await promoteStudents({ fromClass: 'JHS 1', toClass: 'JHS 2', action: 'PROMOTE' });
    expect(promo.affectedCount).toBe(2);

    await fetchAssignments();
    const asg = await createAssignment({
      title: 'HW 1',
      subject: 'Mathematics',
      className: 'JHS 2',
      dueDate: '2026-12-30T17:00:00.000Z',
    });
    await submitStudentAssignment(asg.id, { content: 'My answers' });
    const graded = await gradeStudentSubmission(asg.id, { studentId: 'stu-1', score: 18, feedback: 'Great' });
    expect(graded.score).toBe(18);
    expect(fetchMock).toHaveBeenCalledTimes(14);
  });

  it('uploads multipart media files, resolves media URLs, and runs CSV dry-run + commit imports', async () => {
    setStoredSession({
      accessToken: 'hm-access',
      refreshToken: 'hm-refresh',
      user: {
        id: 'u-1',
        email: 'headmaster@adom.edupulse.gh',
        fullName: 'Dr. Ama Ofori',
        role: 'HEADMASTER',
        schoolId: 's-1',
        institutionCode: 'adom.edupulse.gh',
        schoolName: 'Adom Academy',
      },
    });

    expect(resolveMediaUrl('/api/v1/media/asset-1')).toContain('/media/asset-1');
    expect(resolveMediaUrl('https://cdn.example.com/logo.png')).toBe('https://cdn.example.com/logo.png');
    expect(resolveMediaUrl(null)).toBeNull();

    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      expect(init?.credentials).toBe('include');
      if (url.endsWith('/media/upload')) {
        expect(init?.body).toBeInstanceOf(FormData);
        return jsonResponse(
          {
            id: 'asset-1',
            url: '/api/v1/media/asset-1',
            category: 'SCHOOL_LOGO',
            originalName: 'logo.png',
            mimeType: 'image/png',
            sizeBytes: 128,
            createdAt: '2026-12-23T03:00:00.000Z',
          },
          201,
        );
      }
      if (url.endsWith('/import/csv')) {
        const body = JSON.parse(String(init?.body || '{}'));
        if (body.dryRun) {
          return jsonResponse({
            dryRun: true,
            target: 'students',
            totalRows: 2,
            validCount: 2,
            errorCount: 0,
            errors: [],
            preview: [{ studentCode: 'EP-10', fullName: 'Kofi Mensah' }],
          });
        }
        return jsonResponse({ dryRun: false, target: 'students', importedCount: 2, errorCount: 0, errors: [] }, 201);
      }
      return jsonResponse({}, 404);
    });

    const file = new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], 'logo.png', { type: 'image/png' });
    const uploaded = await uploadMediaFile({ file, category: 'SCHOOL_LOGO' });
    expect(uploaded.url).toBe('/api/v1/media/asset-1');

    const dry = await importCsvToBackend({
      target: 'students',
      csvText: 'studentCode,fullName,className,guardianName,guardianPhone\nEP-10,Kofi Mensah,JHS 1,Ama Mensah,0240000000',
      dryRun: true,
    });
    expect(dry.validCount).toBe(2);

    const committed = await importCsvToBackend({
      target: 'students',
      csvText: 'studentCode,fullName,className,guardianName,guardianPhone\nEP-10,Kofi Mensah,JHS 1,Ama Mensah,0240000000',
      dryRun: false,
    });
    expect(committed.importedCount).toBe(2);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('hydrates multi-page student collections beyond 100 rows and dispatches school notifications', async () => {
    setStoredSession({
      accessToken: 'hm-access',
      refreshToken: 'hm-refresh',
      user: {
        id: 'u-1',
        email: 'headmaster@adom.edupulse.gh',
        fullName: 'Dr. Ama Ofori',
        role: 'HEADMASTER',
        schoolId: 's-1',
        institutionCode: 'adom.edupulse.gh',
        schoolName: 'Adom Academy',
      },
    });

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/students') && url.includes('page=1')) {
        return jsonResponse({
          data: [
            {
              id: 's-1',
              studentCode: 'EP-001',
              fullName: 'Page One Student',
              className: 'JHS 1',
              guardianName: 'G1',
              guardianPhone: '0240000001',
              status: 'ACTIVE',
            },
          ],
          meta: { page: 1, pageSize: 100, total: 101, totalPages: 2 },
        });
      }
      if (url.includes('/students') && url.includes('page=2')) {
        return jsonResponse({
          data: [
            {
              id: 's-2',
              studentCode: 'EP-101',
              fullName: 'Page Two Student',
              className: 'JHS 2',
              guardianName: 'G2',
              guardianPhone: '0240000002',
              status: 'ACTIVE',
            },
          ],
          meta: { page: 2, pageSize: 100, total: 101, totalPages: 2 },
        });
      }
      if (url.endsWith('/notifications/dispatch')) {
        return jsonResponse({
          ok: true,
          type: 'FEE_REMINDERS',
          delivery: 'dev-fallback',
          recipientCount: 3,
          summary: 'Dispatched 3 fee balance reminder(s).',
        });
      }
      if (url.includes('/settings/audit') || url.includes('/reports/snapshots')) {
        return jsonResponse({ data: [] });
      }
      if (url.includes('/settings')) {
        return jsonResponse(null);
      }
      return jsonResponse({ data: [], meta: { page: 1, pageSize: 100, total: 0, totalPages: 1 } });
    });

    const db = await loadDbFromBackend();
    expect(db.students).toHaveLength(2);
    expect(db.students.map((s) => s.id)).toEqual(['EP-001', 'EP-101']);

    const notif = await dispatchSchoolNotifications({ type: 'FEE_REMINDERS' });
    expect(notif.ok).toBe(true);
    expect(notif.recipientCount).toBe(3);
  });
});
