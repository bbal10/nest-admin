import { Injectable } from '@nestjs/common';

interface RateLimitBucket {
  count: number;
  resetAt: number;
}

const DEFAULT_WINDOW_MS = 15 * 60 * 1000; // 15 menit
const DEFAULT_MAX_ATTEMPTS = 10;

/**
 * Lightweight in-memory sliding-window rate limiter untuk proteksi brute-force /admin/login.
 */
@Injectable()
export class AdminRateLimiter {
  private readonly buckets = new Map<string, RateLimitBucket>();

  isBlocked(
    key: string,
    maxAttempts = DEFAULT_MAX_ATTEMPTS,
    now = Date.now(),
  ): boolean {
    const bucket = this.buckets.get(key);
    if (!bucket) return false;
    if (bucket.resetAt <= now) {
      this.buckets.delete(key);
      return false;
    }
    return bucket.count >= maxAttempts;
  }

  recordFailure(
    key: string,
    windowMs = DEFAULT_WINDOW_MS,
    now = Date.now(),
  ): void {
    // Prevent unbounded memory growth under distributed attacks
    if (this.buckets.size > 10_000) {
      for (const [k, b] of this.buckets.entries()) {
        if (b.resetAt <= now) this.buckets.delete(k);
      }
    }

    const existing = this.buckets.get(key);
    if (!existing || existing.resetAt <= now) {
      this.buckets.set(key, { count: 1, resetAt: now + windowMs });
      return;
    }
    existing.count += 1;
  }

  reset(key: string): void {
    this.buckets.delete(key);
  }
}
