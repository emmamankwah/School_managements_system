import { Prisma } from '@prisma/client';
import { NextResponse } from 'next/server';
import { ZodError } from 'zod';

export class ApiError extends Error {
  constructor(
    public readonly statusCode: number,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export interface PaginationParams {
  page: number;
  pageSize: number;
  skip: number;
  search?: string;
  className?: string;
  term?: string;
  status?: string;
}

export function parsePagination(searchParams: URLSearchParams): PaginationParams {
  const rawPage = Number(searchParams.get('page') ?? '1');
  const rawPageSize = Number(searchParams.get('pageSize') ?? '25');
  const page = Number.isFinite(rawPage) && rawPage >= 1 ? Math.floor(rawPage) : 1;
  const pageSize =
    Number.isFinite(rawPageSize) && rawPageSize >= 1
      ? Math.min(100, Math.floor(rawPageSize))
      : 25;

  const search = searchParams.get('search')?.trim() || undefined;
  const className = searchParams.get('className')?.trim() || undefined;
  const term = searchParams.get('term')?.trim() || undefined;
  const status = searchParams.get('status')?.trim() || undefined;

  return {
    page,
    pageSize,
    skip: (page - 1) * pageSize,
    search,
    className,
    term,
    status,
  };
}

export function buildPaginatedResponse<T>(data: T[], total: number, page: number, pageSize: number) {
  return {
    data,
    meta: {
      page,
      pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    },
  };
}

export async function parseJsonBody<T>(req: Request, schema: { parse: (input: unknown) => T }): Promise<T> {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    throw new ApiError(400, 'Request body must be valid JSON.');
  }
  return schema.parse(raw);
}

export async function handleRoute(fn: () => Promise<NextResponse>): Promise<NextResponse> {
  try {
    return await fn();
  } catch (err) {
    if (err instanceof ApiError) {
      const headers: Record<string, string> = {};
      if (
        err.statusCode === 429 &&
        err.details &&
        typeof err.details === 'object' &&
        'retryAfterSec' in err.details
      ) {
        headers['Retry-After'] = String((err.details as { retryAfterSec: number }).retryAfterSec);
      }
      return NextResponse.json(
        { error: err.message, ...(err.details !== undefined && { details: err.details }) },
        { status: err.statusCode, headers },
      );
    }

    if (err instanceof ZodError) {
      return NextResponse.json(
        {
          error: 'Validation failed.',
          details: err.issues.map((issue) => ({
            path: issue.path.join('.'),
            message: issue.message,
          })),
        },
        { status: 400 },
      );
    }

    if (err instanceof Prisma.PrismaClientKnownRequestError) {
      if (err.code === 'P2002') {
        return NextResponse.json(
          { error: 'A record with the same unique identifier already exists.' },
          { status: 409 },
        );
      }
      if (err.code === 'P2025') {
        return NextResponse.json({ error: 'Requested record was not found.' }, { status: 404 });
      }
    }

    console.error('[EduPulse API Error]', err);
    return NextResponse.json({ error: 'Internal server error.' }, { status: 500 });
  }
}
