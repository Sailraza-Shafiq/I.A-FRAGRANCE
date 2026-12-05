export type AdminAuthMode = 'env' | 'claimed' | 'setup_required';

export interface AdminAuthStatus {
  configured: boolean;
  mode: AdminAuthMode;
  authenticated: boolean;
  expiresAt?: string;
}

// Keep admin session token strictly in JavaScript memory (never localStorage/sessionStorage).
let inMemoryAdminToken: string | null = null;
const unauthorizedListeners = new Set<() => void>();

export function getAdminToken(): string | null {
  return inMemoryAdminToken;
}

export function setAdminToken(token: string | null): void {
  inMemoryAdminToken = token;
}

export function clearAdminToken(): void {
  inMemoryAdminToken = null;
}

export function getAdminAuthHeaders(extra: Record<string, string> = {}): Record<string, string> {
  if (!inMemoryAdminToken) {
    return {...extra};
  }
  return {
    ...extra,
    Authorization: `Bearer ${inMemoryAdminToken}`,
  };
}

export function onAdminUnauthorized(listener: () => void): () => void {
  unauthorizedListeners.add(listener);
  return () => {
    unauthorizedListeners.delete(listener);
  };
}

export function notifyAdminUnauthorizedIfNeeded(status: number): void {
  if (status === 401) {
    inMemoryAdminToken = null;
    for (const listener of unauthorizedListeners) {
      listener();
    }
  }
}

async function parseAuthJson<T>(response: Response): Promise<Partial<T> & {error?: string}> {
  const contentType = (response.headers.get('content-type') || '').toLowerCase();
  const rawText = await response.text();
  const trimmed = rawText.trim();
  if (!trimmed) return {};
  if (contentType.includes('text/html') || /^<(?:!doctype|html)/i.test(trimmed)) {
    return {
      error: `Admin auth API returned HTML instead of JSON (HTTP ${response.status}). Ensure /api/* routes reach the backend.`,
    } as Partial<T> & {error?: string};
  }
  try {
    return JSON.parse(trimmed) as Partial<T> & {error?: string};
  } catch {
    return {};
  }
}

export async function fetchAdminAuthStatus(): Promise<AdminAuthStatus> {
  const response = await fetch('/api/admin/auth/status', {
    method: 'GET',
    headers: getAdminAuthHeaders({Accept: 'application/json'}),
    cache: 'no-store',
  });

  const data = await parseAuthJson<AdminAuthStatus>(response);
  if (!response.ok || !data.mode) {
    throw new Error(
      data.error || `Unable to check admin authentication status (HTTP ${response.status}).`
    );
  }

  if (!data.authenticated && inMemoryAdminToken) {
    inMemoryAdminToken = null;
  }

  return {
    configured: Boolean(data.configured),
    mode: data.mode,
    authenticated: Boolean(data.authenticated),
    expiresAt: data.expiresAt,
  };
}

export async function setupInitialAdminPasswordRequest(password: string): Promise<{
  token: string;
  mode: AdminAuthMode;
  expiresAt?: string;
}> {
  const response = await fetch('/api/admin/auth/setup', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({password}),
  });

  const data = await parseAuthJson<{token: string; mode: AdminAuthMode; expiresAt?: string}>(
    response
  );
  if (!response.ok || !data.token) {
    throw new Error(
      data.error || `Unable to complete admin setup (HTTP ${response.status}).`
    );
  }

  inMemoryAdminToken = data.token;
  return {
    token: data.token,
    mode: data.mode ?? 'claimed',
    expiresAt: data.expiresAt,
  };
}

export async function loginAdminRequest(password: string): Promise<{
  token: string;
  mode: AdminAuthMode;
  expiresAt?: string;
}> {
  const response = await fetch('/api/admin/auth/login', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({password}),
  });

  const data = await parseAuthJson<{token: string; mode: AdminAuthMode; expiresAt?: string}>(
    response
  );
  if (!response.ok || !data.token) {
    throw new Error(data.error || `Sign in failed (HTTP ${response.status}).`);
  }

  inMemoryAdminToken = data.token;
  return {
    token: data.token,
    mode: data.mode ?? 'env',
    expiresAt: data.expiresAt,
  };
}

export async function logoutAdminRequest(): Promise<void> {
  const headers = getAdminAuthHeaders({Accept: 'application/json'});
  inMemoryAdminToken = null;
  try {
    await fetch('/api/admin/auth/logout', {
      method: 'POST',
      headers,
    });
  } catch {
    // Ignore network errors on sign-out after clearing local memory token
  }
}
