import type { RateLimitResult } from "./types.js";

export class SlidingWindowRateLimiter {
  private readonly buckets = new Map<string, number[]>();
  private readonly maxRequests: number;
  private readonly windowMs: number;
  private lastPruneAt = Date.now();

  constructor(maxRequests: number, windowMs: number) {
    this.maxRequests = Math.max(1, maxRequests);
    this.windowMs = Math.max(1_000, windowMs);
  }

  check(key: string, now = Date.now()): RateLimitResult {
    this.pruneIfNeeded(now);

    const active = (this.buckets.get(key) ?? []).filter(
      (ts) => now - ts < this.windowMs
    );

    if (active.length >= this.maxRequests) {
      const oldest = active[0] ?? now;
      const resetAtMs = oldest + this.windowMs;
      const retryAfterSec = Math.max(1, Math.ceil((resetAtMs - now) / 1000));
      this.buckets.set(key, active);
      return {
        allowed: false,
        limit: this.maxRequests,
        remaining: 0,
        resetEpochSec: Math.ceil(resetAtMs / 1000),
        retryAfterSec
      };
    }

    active.push(now);
    this.buckets.set(key, active);
    const oldest = active[0] ?? now;
    const resetAtMs = oldest + this.windowMs;

    return {
      allowed: true,
      limit: this.maxRequests,
      remaining: Math.max(0, this.maxRequests - active.length),
      resetEpochSec: Math.ceil(resetAtMs / 1000),
      retryAfterSec: 0
    };
  }

  reset(): void {
    this.buckets.clear();
  }

  private pruneIfNeeded(now: number): void {
    if (now - this.lastPruneAt < this.windowMs) {
      return;
    }
    this.lastPruneAt = now;
    for (const [key, timestamps] of this.buckets.entries()) {
      const fresh = timestamps.filter((ts) => now - ts < this.windowMs);
      if (fresh.length === 0) {
        this.buckets.delete(key);
      } else {
        this.buckets.set(key, fresh);
      }
    }
  }
}
