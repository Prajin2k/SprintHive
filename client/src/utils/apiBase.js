/**
 * Normalize VITE_API_URL so callers never produce duplicate /api/api prefixes
 * and local development seamlessly uses the Vite '/api' proxy.
 */
export function resolveApiBaseUrl(rawUrl = import.meta.env?.VITE_API_URL) {
  const trimmed = typeof rawUrl === 'string' ? rawUrl.trim().replace(/\/+$/, '') : '';
  if (!trimmed) return '/api';
  return trimmed.endsWith('/api') ? trimmed : `${trimmed}/api`;
}

/**
 * Derive the Socket.io server origin from VITE_API_URL (stripping any '/api' suffix).
 */
export function resolveSocketUrl(rawUrl = import.meta.env?.VITE_API_URL, isProd = import.meta.env?.PROD) {
  const trimmed = typeof rawUrl === 'string' ? rawUrl.trim().replace(/\/+$/, '') : '';
  if (trimmed) {
    return trimmed.endsWith('/api') ? trimmed.slice(0, -4) : trimmed;
  }
  if (isProd && typeof window !== 'undefined') {
    return window.location.origin;
  }
  return 'http://localhost:5000';
}
