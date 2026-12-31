/**
 * Lightweight sliding-window rate limiter (per key/userId) for internal AI routes.
 * Note: In serverless environments each warm instance maintains its own map;
 * external `/api/v1/*` routes enforce persistent database-backed limits in Supabase.
 */
const buckets = new Map<string, number[]>();

export function checkSlidingRateLimit(
  key: string,
  limit = 12,
  windowMs = 60_000,
  now = Date.now()
): { allowed: boolean; remaining: number; retryAfterSec: number } {
  const cutoff = now - windowMs;
  const recent = (buckets.get(key) ?? []).filter((ts) => ts > cutoff);

  if (recent.length >= limit) {
    const oldest = recent[0] ?? now;
    const retryAfterSec = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    buckets.set(key, recent);
    return { allowed: false, remaining: 0, retryAfterSec };
  }

  recent.push(now);
  buckets.set(key, recent);
  return {
    allowed: true,
    remaining: Math.max(0, limit - recent.length),
    retryAfterSec: 0,
  };
}

export function resetRateLimiterForTests() {
  buckets.clear();
}
