export const CATALOG_CACHE_TTL_MS = 60 * 60 * 1000; // 60 minutes
export const QUOTA_BACKOFF_MS = 5 * 60 * 1000; // 5 minutes retry backoff on 429 / resource-exhausted

export const SERVICES_CACHE_KEY_PUBLIC = 'ghourismm_services_cache_v1_public';
export const SERVICES_CACHE_KEY_ADMIN = 'ghourismm_services_cache_v1_admin';
export const CATEGORIES_CACHE_KEY_PUBLIC = 'ghourismm_categories_cache_v1_public';
export const CATEGORIES_CACHE_KEY_ADMIN = 'ghourismm_categories_cache_v1_admin';
export const ADMIN_ROLE_SESSION_KEY_PREFIX = 'ghourismm_admin_role_v1_';

export interface CatalogCacheEntry<T> {
  items: T[];
  updatedAt: number;
}

const memoryCache = new Map<string, CatalogCacheEntry<unknown>>();

export function isQuotaExceededError(err: unknown): boolean {
  if (!err) return false;
  if (typeof err === 'object') {
    const e = err as { code?: unknown; status?: unknown; message?: unknown };
    const code = String(e.code || '').toLowerCase();
    const msg = String(e.message || '').toLowerCase();
    const status = Number(e.status || 0);
    if (status === 429) return true;
    if (code.includes('resource-exhausted') || code.includes('resource_exhausted')) return true;
    if (msg.includes('quota exceeded') || msg.includes('resource-exhausted') || msg.includes('resource_exhausted')) {
      return true;
    }
    if (msg.includes('429')) return true;
  }
  const text = String(err).toLowerCase();
  return (
    text.includes('quota exceeded') ||
    text.includes('resource-exhausted') ||
    text.includes('resource_exhausted')
  );
}

export function isCacheFresh(
  entry: { updatedAt: number } | null | undefined,
  ttlMs: number = CATALOG_CACHE_TTL_MS,
  nowMs: number = Date.now()
): boolean {
  if (!entry || !Number.isFinite(entry.updatedAt) || entry.updatedAt <= 0) return false;
  return nowMs - entry.updatedAt < ttlMs;
}

export function readCatalogCache<T>(key: string): CatalogCacheEntry<T> | null {
  const mem = memoryCache.get(key) as CatalogCacheEntry<T> | undefined;
  if (mem && Array.isArray(mem.items) && Number.isFinite(mem.updatedAt)) {
    return mem;
  }
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CatalogCacheEntry<T>>;
    if (!Array.isArray(parsed?.items) || !Number.isFinite(parsed?.updatedAt)) {
      return null;
    }
    const entry: CatalogCacheEntry<T> = {
      items: parsed.items,
      updatedAt: Number(parsed.updatedAt),
    };
    memoryCache.set(key, entry as CatalogCacheEntry<unknown>);
    return entry;
  } catch {
    return null;
  }
}

export function writeCatalogCache<T>(
  key: string,
  items: T[],
  updatedAt: number = Date.now()
): CatalogCacheEntry<T> {
  const entry: CatalogCacheEntry<T> = { items, updatedAt };
  memoryCache.set(key, entry as CatalogCacheEntry<unknown>);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(key, JSON.stringify(entry));
    } catch {
      // Browser storage may be full or restricted; keep in-memory cache intact.
    }
  }
  return entry;
}

export function clearCatalogCache(key?: string): void {
  if (key) {
    memoryCache.delete(key);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.removeItem(key);
      } catch {
        // Ignore storage errors
      }
    }
    return;
  }
  memoryCache.clear();
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(SERVICES_CACHE_KEY_PUBLIC);
      window.localStorage.removeItem(SERVICES_CACHE_KEY_ADMIN);
      window.localStorage.removeItem(CATEGORIES_CACHE_KEY_PUBLIC);
      window.localStorage.removeItem(CATEGORIES_CACHE_KEY_ADMIN);
    } catch {
      // Ignore storage errors
    }
  }
}
