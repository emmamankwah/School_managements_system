import Redis from 'ioredis';
import type { NextRequest } from 'next/server';
import { ApiError } from './http';

interface RateLimitBucket {
  count: number;
  resetAt: number;
}

export interface RateLimitStore {
  increment(key: string, windowMs: number): Promise<{ count: number; ttlMs: number }>;
  clear(key: string): Promise<void>;
}

const buckets = new Map<string, RateLimitBucket>();

let cachedRedisClient: Redis | null = null;
let cachedRedisUrl = '';

function getRedisClient(): Redis | null {
  const url = process.env.REDIS_URL?.trim();
  if (!url) return null;
  if (!cachedRedisClient || cachedRedisUrl !== url) {
    cachedRedisClient = new Redis(url, {
      maxRetriesPerRequest: 1,
      enableReadyCheck: true,
      connectTimeout: 2000,
      lazyConnect: true,
    });
    cachedRedisClient.on('error', () => {
      // Prevent unhandled error events; distributed calls fall back to memory if Redis is unreachable
    });
    cachedRedisUrl = url;
  }
  return cachedRedisClient;
}

export function getClientIp(req: NextRequest): string {
  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim();
    if (first) return first;
  }
  return req.headers.get('x-real-ip')?.trim() || '127.0.0.1';
}

export function checkRateLimit(key: string, maxRequests: number, windowMs: number): void {
  const now = Date.now();
  const existing = buckets.get(key);

  if (!existing || existing.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return;
  }

  if (existing.count >= maxRequests) {
    const retryAfterSec = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));
    throw new ApiError(
      429,
      `Too many requests. Please try again in ${retryAfterSec} second(s).`,
      { retryAfterSec },
    );
  }

  existing.count += 1;
}

/**
 * Distributed rate limiter backed by Redis (when REDIS_URL is set) with automatic
 * graceful fallback to the in-memory sliding-window store in single-instance / local dev.
 */
export async function checkRateLimitDistributed(
  key: string,
  maxRequests: number,
  windowMs: number,
  customStore?: RateLimitStore,
): Promise<void> {
  if (customStore) {
    const { count, ttlMs } = await customStore.increment(key, windowMs);
    if (count > maxRequests) {
      const retryAfterSec = Math.max(1, Math.ceil(ttlMs / 1000));
      throw new ApiError(
        429,
        `Too many requests. Please try again in ${retryAfterSec} second(s).`,
        { retryAfterSec },
      );
    }
    return;
  }

  const redis = getRedisClient();
  if (!redis) {
    checkRateLimit(key, maxRequests, windowMs);
    return;
  }

  const redisKey = `edupulse:rl:${key}`;
  try {
    if (redis.status === 'wait') {
      await redis.connect();
    }
    const count = await redis.incr(redisKey);
    let ttlMs = await redis.pttl(redisKey);
    if (count === 1 || ttlMs < 0) {
      await redis.pexpire(redisKey, windowMs);
      ttlMs = windowMs;
    }
    if (count > maxRequests) {
      const retryAfterSec = Math.max(1, Math.ceil(ttlMs / 1000));
      throw new ApiError(
        429,
        `Too many requests. Please try again in ${retryAfterSec} second(s).`,
        { retryAfterSec },
      );
    }
  } catch (err) {
    if (err instanceof ApiError) throw err;
    // Fallback cleanly to in-memory bucket if Redis is temporarily unavailable
    checkRateLimit(key, maxRequests, windowMs);
  }
}

export function clearRateLimit(key: string): void {
  buckets.delete(key);
}

export async function clearRateLimitDistributed(
  key: string,
  customStore?: RateLimitStore,
): Promise<void> {
  buckets.delete(key);
  if (customStore) {
    await customStore.clear(key);
    return;
  }
  const redis = getRedisClient();
  if (!redis) return;
  try {
    await redis.del(`edupulse:rl:${key}`);
  } catch {
    // Ignore transient Redis cleanup errors
  }
}

export function resetAllRateLimits(): void {
  buckets.clear();
}
