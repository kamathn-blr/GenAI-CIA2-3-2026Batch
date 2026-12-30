export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAtMs: number;
  retryAfterSeconds: number;
}

const buckets = new Map<string, number[]>();
const MAX_BUCKETS = 2000;

/**
 * Sliding-window in-memory rate limiter for per-user / per-key operation protection.
 */
export function checkRateLimit(
  key: string,
  limit: number,
  windowMs: number,
  nowMs: number = Date.now(),
): RateLimitResult {
  const safeLimit = Math.max(1, Math.floor(limit));
  const safeWindowMs = Math.max(1, windowMs);
  const windowStart = nowMs - safeWindowMs;

  if (!buckets.has(key) && buckets.size >= MAX_BUCKETS) {
    const oldestKey = buckets.keys().next().value;
    if (oldestKey !== undefined) {
      buckets.delete(oldestKey);
    }
  }

  const existing = buckets.get(key) ?? [];
  const active = existing.filter((ts) => ts > windowStart);

  if (active.length >= safeLimit) {
    const oldest = active[0] ?? nowMs;
    const resetAtMs = oldest + safeWindowMs;
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((resetAtMs - nowMs) / 1000),
    );
    buckets.set(key, active);
    return {
      allowed: false,
      limit: safeLimit,
      remaining: 0,
      resetAtMs,
      retryAfterSeconds,
    };
  }

  active.push(nowMs);
  buckets.set(key, active);

  return {
    allowed: true,
    limit: safeLimit,
    remaining: Math.max(0, safeLimit - active.length),
    resetAtMs: nowMs + safeWindowMs,
    retryAfterSeconds: 0,
  };
}

export function resetRateLimitsForTests(): void {
  buckets.clear();
}
