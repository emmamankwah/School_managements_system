export default function ApiIndexPage() {
  const endpoints = [
    'GET  /api/v1/health',
    'POST /api/v1/auth/register-school',
    'POST /api/v1/auth/login',
    'POST /api/v1/auth/refresh',
    'POST /api/v1/auth/logout',
    'POST /api/v1/auth/change-password',
    'POST /api/v1/auth/forgot-password',
    'POST /api/v1/auth/reset-password',
    'GET  /api/v1/auth/me',
    'GET|POST /api/v1/users',
    'GET|PATCH|DELETE /api/v1/users/:id',
    'GET|POST /api/v1/students',
    'GET|PATCH|DELETE /api/v1/students/:id',
    'GET|POST /api/v1/teachers',
    'GET|PATCH|DELETE /api/v1/teachers/:id',
    'GET|POST /api/v1/attendance',
    'PATCH|DELETE /api/v1/attendance/:id',
    'GET|POST /api/v1/results',
    'PATCH|DELETE /api/v1/results/:id',
    'GET|POST /api/v1/fees',
    'PATCH|DELETE /api/v1/fees/:id',
    'GET|POST /api/v1/payments',
    'PATCH /api/v1/payments/:id',
    'POST /api/v1/payments/webhooks/paystack',
    'GET|POST /api/v1/announcements',
    'PATCH|DELETE /api/v1/announcements/:id',
    'GET|POST /api/v1/calendar',
    'PATCH|DELETE /api/v1/calendar/:id',
    'GET|PATCH /api/v1/settings',
    'GET /api/v1/settings/audit',
    'GET /api/v1/reports/overview',
    'GET|POST /api/v1/reports/snapshots',
    'DELETE /api/v1/reports/snapshots/:id',
  ];

  return (
    <main style={{ maxWidth: 720, margin: '0 auto' }}>
      <h1 style={{ marginBottom: 8 }}>ROT Ghana / EduPulse Backend API</h1>
      <p style={{ color: '#475569', marginTop: 0 }}>
        Next.js App Router Route Handlers + Prisma ORM + PostgreSQL with multi-tenant 5-role RBAC.
      </p>
      <pre
        style={{
          background: '#f8fafc',
          border: '1px solid #e2e8f0',
          borderRadius: 8,
          padding: 16,
          overflowX: 'auto',
          lineHeight: 1.6,
        }}
      >
        {endpoints.join('\n')}
      </pre>
    </main>
  );
}
