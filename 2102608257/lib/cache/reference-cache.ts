/**
 * Bounded in-memory cache and per-Supabase-client request deduplication
 * for rarely-changing reference data (user profile preferences, tariff profiles,
 * and static OpenAPI specifications).
 *
 * Cross-request user caching ONLY activates when a SupabaseClient has been
 * explicitly registered for that authenticated userId in session.ts, preventing
 * any cross-user or RLS bypass when untrusted/mismatched clients are passed.
 */

export type UserReferenceNamespace = "profile" | "tariffs";

const DEFAULT_USER_CACHE_TTL_MS = 60_000;
const MAX_USER_CACHE_ENTRIES = 500;

interface CacheEntry<T> {
  value: T;
  epoch: number;
  expiresAt: number;
}

const verifiedClientUsers = new WeakMap<object, string>();
const clientInflightDedupe = new WeakMap<object, Map<string, Promise<unknown>>>();
const userEpoch = new Map<string, number>();
const userReferenceStore = new Map<string, CacheEntry<unknown>>();
const staticCacheStore = new Map<string, { value: unknown; expiresAt: number }>();

function getEpoch(userId: string): number {
  return userEpoch.get(userId) ?? 0;
}

function makeUserCacheKey(
  namespace: UserReferenceNamespace,
  userId: string,
): string {
  return `${namespace}:${userId}`;
}

export function registerVerifiedClientUser(
  client: object | null | undefined,
  userId: string,
): void {
  if (!client || typeof client !== "object" || !userId) return;
  verifiedClientUsers.set(client, userId);
}

export function isVerifiedClientForUser(
  client: object | null | undefined,
  userId: string,
): boolean {
  if (!client || typeof client !== "object") return false;
  return verifiedClientUsers.get(client) === userId;
}

/**
 * Deduplicates identical read calls made against the same SupabaseClient instance
 * (for example, multiple parallel server helpers inside one request).
 * Safe against RLS tests because it never crosses client instances.
 */
export async function dedupeByClient<T>(
  client: object,
  key: string,
  loader: () => Promise<T>,
): Promise<T> {
  let map = clientInflightDedupe.get(client);
  if (!map) {
    map = new Map<string, Promise<unknown>>();
    clientInflightDedupe.set(client, map);
  }

  const existing = map.get(key) as Promise<T> | undefined;
  if (existing) {
    return existing;
  }

  const promise = loader().catch((err) => {
    map?.delete(key);
    throw err;
  });
  map.set(key, promise);
  return promise;
}

export function clearClientDedupeKey(
  client: object | null | undefined,
  key: string,
): void {
  if (!client || typeof client !== "object") return;
  clientInflightDedupe.get(client)?.delete(key);
}

export function readCachedUserReference<T>(
  client: object,
  namespace: UserReferenceNamespace,
  userId: string,
): T | null {
  if (!isVerifiedClientForUser(client, userId)) {
    return null;
  }

  const key = makeUserCacheKey(namespace, userId);
  const entry = userReferenceStore.get(key);
  if (!entry) return null;

  if (entry.epoch !== getEpoch(userId) || Date.now() > entry.expiresAt) {
    userReferenceStore.delete(key);
    return null;
  }

  return entry.value as T;
}

export function writeCachedUserReference<T>(
  client: object,
  namespace: UserReferenceNamespace,
  userId: string,
  value: T,
  ttlMs: number = DEFAULT_USER_CACHE_TTL_MS,
): void {
  if (!isVerifiedClientForUser(client, userId)) {
    return;
  }

  if (userReferenceStore.size >= MAX_USER_CACHE_ENTRIES) {
    const oldest = userReferenceStore.keys().next().value;
    if (oldest !== undefined) {
      userReferenceStore.delete(oldest);
    }
  }

  const key = makeUserCacheKey(namespace, userId);
  userReferenceStore.set(key, {
    value,
    epoch: getEpoch(userId),
    expiresAt: Date.now() + ttlMs,
  });
}

export function invalidateUserReferenceCache(
  userId: string,
  namespace?: UserReferenceNamespace,
): void {
  userEpoch.set(userId, getEpoch(userId) + 1);
  if (namespace) {
    userReferenceStore.delete(makeUserCacheKey(namespace, userId));
  } else {
    userReferenceStore.delete(makeUserCacheKey("profile", userId));
    userReferenceStore.delete(makeUserCacheKey("tariffs", userId));
  }
}

export function getOrComputeStaticCache<T>(
  key: string,
  compute: () => T,
  ttlMs: number = 300_000,
): T {
  const now = Date.now();
  const cached = staticCacheStore.get(key);
  if (cached && now <= cached.expiresAt) {
    return cached.value as T;
  }

  const value = compute();
  staticCacheStore.set(key, {
    value,
    expiresAt: now + ttlMs,
  });
  return value;
}

export function clearAllReferenceCaches(): void {
  userEpoch.clear();
  userReferenceStore.clear();
  staticCacheStore.clear();
}
