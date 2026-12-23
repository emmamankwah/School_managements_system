import { NextRequest, NextResponse } from 'next/server';

const ALLOWED_ORIGINS = (
  process.env.CORS_ORIGIN ?? 'http://localhost:5173,http://localhost:4173,http://127.0.0.1:4173'
)
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

function resolveCorsOrigin(requestOrigin: string | null): {
  origin: string | null;
  allowCredentials: boolean;
} {
  if (!requestOrigin) return { origin: null, allowCredentials: false };
  if (ALLOWED_ORIGINS.includes(requestOrigin)) {
    return { origin: requestOrigin, allowCredentials: true };
  }
  if (ALLOWED_ORIGINS.includes('*')) {
    return { origin: '*', allowCredentials: false };
  }
  return { origin: null, allowCredentials: false };
}

export function middleware(req: NextRequest) {
  const { origin, allowCredentials } = resolveCorsOrigin(req.headers.get('origin'));

  if (req.method === 'OPTIONS') {
    const preflight = new NextResponse(null, { status: 204 });
    if (origin) {
      preflight.headers.set('Access-Control-Allow-Origin', origin);
      if (allowCredentials) {
        preflight.headers.set('Access-Control-Allow-Credentials', 'true');
      }
      preflight.headers.set('Access-Control-Allow-Methods', 'GET,POST,PATCH,PUT,DELETE,OPTIONS');
      preflight.headers.set(
        'Access-Control-Allow-Headers',
        'Authorization, Content-Type, X-Requested-With',
      );
      preflight.headers.set('Vary', 'Origin');
    }
    return preflight;
  }

  const res = NextResponse.next();
  if (origin) {
    res.headers.set('Access-Control-Allow-Origin', origin);
    if (allowCredentials) {
      res.headers.set('Access-Control-Allow-Credentials', 'true');
    }
    res.headers.set('Vary', 'Origin');
  }
  res.headers.set('X-Content-Type-Options', 'nosniff');
  res.headers.set('X-Frame-Options', 'DENY');
  res.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  return res;
}

export const config = {
  matcher: ['/api/:path*'],
};
