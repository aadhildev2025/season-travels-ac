interface CacheEntry {
  data: any;
  timestamp: number;
}

export const BASE_PATH = (process.env.NEXT_PUBLIC_BASE_PATH || '').replace(/\/$/, '');

export function withBasePath(p: string): string {
  const normalized = p.startsWith('/') ? p : `/${p}`;
  return `${BASE_PATH}${normalized}`;
}

const STORAGE_PREFIX = 'st_cache_';
const apiCache = new Map<string, CacheEntry>();
const inFlightRequests = new Map<string, Promise<any>>();
let cacheGeneration = 0;
const GET_TIMEOUT_MS = 30000;
const WRITE_TIMEOUT_MS = 45000;
const FRESH_CACHE_TTL_MS = 3 * 1000; // 3 seconds fresh to deduplicate simultaneous mounts; always revalidate after
const STALE_CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutes stale-while-revalidate

function getStorageCache(key: string): CacheEntry | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = sessionStorage.getItem(STORAGE_PREFIX + key);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function setStorageCache(key: string, entry: CacheEntry) {
  if (typeof window === 'undefined') return;
  try {
    // Keep payload reasonable
    const serialized = JSON.stringify(entry);
    if (serialized.length < 2500000) {
      sessionStorage.setItem(STORAGE_PREFIX + key, serialized);
    }
  } catch {
    // Ignore quota or private browsing errors
  }
}

function clearStorageCache() {
  if (typeof window === 'undefined') return;
  try {
    for (let i = sessionStorage.length - 1; i >= 0; i--) {
      const k = sessionStorage.key(i);
      if (k && k.startsWith(STORAGE_PREFIX)) {
        sessionStorage.removeItem(k);
      }
    }
  } catch {}
}

export function markCacheStale() {
  for (const [k, entry] of apiCache.entries()) {
    apiCache.set(k, { ...entry, timestamp: 1 });
  }
  if (typeof window !== 'undefined') {
    try {
      for (let i = 0; i < sessionStorage.length; i++) {
        const k = sessionStorage.key(i);
        if (k && k.startsWith(STORAGE_PREFIX)) {
          const raw = sessionStorage.getItem(k);
          if (raw) {
            const parsed = JSON.parse(raw);
            parsed.timestamp = 1;
            sessionStorage.setItem(k, JSON.stringify(parsed));
          }
        }
      }
    } catch {}
  }
}

export function clearApiCache() {
  cacheGeneration++;
  apiCache.clear();
  inFlightRequests.clear();
  clearStorageCache();
}

export function getCachedApiData<T = any>(url: string): T | null {
  let entry: CacheEntry | null | undefined = apiCache.get(url);
  if (!entry) {
    entry = getStorageCache(url);
    if (entry && entry.data) {
      apiCache.set(url, entry);
    }
  }
  if (entry && entry.data) return entry.data;

  // Fuzzy match fallback: if exact URL not found, match by base endpoint and companyId
  // but NEVER cross-match single-item queries (with id/_id) with collection queries, or action queries
  const [base, queryString] = url.split('?');
  if (queryString) {
    const params = new URLSearchParams(queryString);
    const compId = params.get('companyId');
    const hasId = params.has('id') || params.has('_id');
    const hasAction = params.has('action');
    for (const [key, val] of apiCache.entries()) {
      if (key.startsWith(base)) {
        const keyHasId = key.includes('id=') || key.includes('_id=');
        const keyHasAction = key.includes('action=');
        if (hasId !== keyHasId) continue;
        if (hasAction !== keyHasAction) continue;
        if (!compId || key.includes(`companyId=${compId}`)) {
          return val.data;
        }
      }
    }
  }
  return null;
}

export function getCachedData<T = any>(url: string): T | null {
  const result = getCachedApiData(url);
  if (!result) return null;
  if (result.success && result.data !== undefined) {
    return result.data as T;
  }
  return result as T;
}

export function hasCachedApiData(url: string): boolean {
  const result = getCachedApiData(url);
  return !!(result && result.success);
}

export function seedApiCache(url: string, data: any) {
  if (typeof window === 'undefined' || !url || !data) return;
  // Seed as stale (timestamp: 1) so cached/One.com snapshot renders in 0ms while live DB still refreshes
  const entry: CacheEntry = { data, timestamp: 1 };
  apiCache.set(url, entry);
  setStorageCache(url, entry);
}

export function prefetchApi(url: string) {
  if (typeof window === 'undefined') return;
  const cached = apiCache.get(url);
  const now = Date.now();
  if (cached && now - cached.timestamp < FRESH_CACHE_TTL_MS) {
    return;
  }
  fetchApi(url).catch(() => {});
}

/** Read the current auth token from localStorage (client only). */
export function getToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem('token');
}

/**
 * Decode a JWT payload client-side to check expiry without needing a JWT library.
 * Returns true if the token is expired or malformed.
 */
export function isTokenExpired(token: string): boolean {
  try {
    const payloadPart = token.split('.')[1];
    if (!payloadPart) return true;
    const decoded = atob(payloadPart.replace(/-/g, '+').replace(/_/g, '/'));
    const payload = JSON.parse(decoded);
    const exp = payload?.exp;
    if (!exp) return true;
    return Date.now() >= exp * 1000;
  } catch {
    return true;
  }
}

export async function fetchApi<T = any>(
  url: string,
  options: RequestInit = {}
): Promise<{ success: boolean; data?: T; token?: string; user?: any; companies?: any; error?: string; [key: string]: any }> {
  const method = (options.method || 'GET').toUpperCase();

  // Mark cache stale on write operations (POST, PUT, DELETE, PATCH) so UI still renders in 0ms while revalidating
  if (method !== 'GET') {
    markCacheStale();
  }

  // Check cache for GET requests
  const now = Date.now();
  if (method === 'GET' && options.cache !== 'no-store') {
    let cached = apiCache.get(url);
    if (!cached) {
      const storageEntry = getStorageCache(url);
      if (storageEntry && storageEntry.data) {
        cached = storageEntry;
        apiCache.set(url, storageEntry);
      }
    }
    if (cached) {
      // If within fresh window, return cached immediately (0ms)
      if (now - cached.timestamp < FRESH_CACHE_TTL_MS) {
        return cached.data;
      }
      // If within stale window, return cached immediately (0ms) and revalidate in background
      if (now - cached.timestamp < STALE_CACHE_TTL_MS) {
        if (!inFlightRequests.has(url)) {
          executeRequest(url, options, method);
        }
        return cached.data;
      }
    }

    // Reuse in-flight GET requests to eliminate duplicate simultaneous fetches
    if (inFlightRequests.has(url)) {
      return inFlightRequests.get(url)!;
    }
  }

  return executeRequest(url, options, method);
}

async function executeRequest(url: string, options: RequestInit, method: string, retryCount = 0): Promise<any> {
  const requestGeneration = cacheGeneration;
  const timeoutMs = method === 'GET' && !url.includes('send-email') ? GET_TIMEOUT_MS : WRITE_TIMEOUT_MS;
  const requestPromise = (async () => {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timeoutId = controller
      ? setTimeout(() => controller.abort(), timeoutMs)
      : null;

    try {
      const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        ...(options.headers as Record<string, string>),
      };

      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }

      const apiBase = (process.env.NEXT_PUBLIC_API_URL || '').replace(/\/$/, '');
      const isSameOriginApp =
        typeof window !== 'undefined' &&
        (window.location.hostname === 'localhost' ||
          window.location.hostname === '127.0.0.1' ||
          window.location.hostname.endsWith('.vercel.app'));
      const requestUrl =
        !isSameOriginApp && url.startsWith('/')
          ? apiBase === 'SAME_ORIGIN' || !apiBase
            ? withBasePath(url)
            : `${apiBase}${url}`
          : url;

      const response = await fetch(requestUrl, {
        ...options,
        cache: 'no-store',
        headers,
        signal: options.signal ?? controller?.signal,
      });

      if (method === 'GET' && retryCount < 1 && (response.status === 502 || response.status === 503 || response.status === 504)) {
        if (timeoutId) clearTimeout(timeoutId);
        await new Promise((r) => setTimeout(r, 300));
        return executeRequest(url, options, method, retryCount + 1);
      }

      const contentType = response.headers.get('content-type') || '';
      let result: any;

      if (contentType.includes('application/json')) {
        result = await response.json();
      } else {
        const text = await response.text();
        if (response.status === 404) {
          return {
            success: false,
            error: 'Server route not found (404). Please ensure you are accessing the app at http://localhost:3000.',
          };
        }
        return {
          success: false,
          error: `Server responded with status ${response.status}: ${text.slice(0, 100)}`,
        };
      }

      // Handle 401 Unauthorized: clear the stale/invalid token and notify
      // listeners so the app can redirect to login instead of staying stuck.
      if (response.status === 401) {
        if (typeof window !== 'undefined') {
          localStorage.removeItem('token');
          try {
            window.dispatchEvent(new Event('auth:unauthorized'));
          } catch {}
        }
        return {
          success: false,
          error: result?.error || 'Unauthorized. Please sign in again.',
          unauthorized: true,
        };
      }

      // Only cache GET results if no write/clear invalidated the cache while in flight
      if (method === 'GET' && result.success && requestGeneration === cacheGeneration) {
        const entry = { data: result, timestamp: Date.now() };
        apiCache.set(url, entry);
        setStorageCache(url, entry);
      }

      return result;
    } catch (error: any) {
      if (method === 'GET' && retryCount < 1 && error?.name !== 'AbortError') {
        if (timeoutId) clearTimeout(timeoutId);
        await new Promise((r) => setTimeout(r, 300));
        return executeRequest(url, options, method, retryCount + 1);
      }
      if (error?.name === 'AbortError') {
        return { success: false, error: 'Request timed out. Please try again.' };
      }
      return { success: false, error: error.message || 'Network request failed' };
    } finally {
      if (timeoutId) clearTimeout(timeoutId);
      if (method === 'GET' && options.cache !== 'no-store') {
        inFlightRequests.delete(url);
      }
    }
  })();

  if (method === 'GET' && options.cache !== 'no-store') {
    inFlightRequests.set(url, requestPromise);
  }

  return requestPromise;
}
