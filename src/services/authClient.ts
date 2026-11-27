export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: string;
  totpEnabled: boolean;
}

export interface AuthSessionState {
  user: AuthUser;
  csrfToken: string;
  activeSessionsCount: number;
}

export interface ActiveSessionInfo {
  id: string;
  ip: string;
  userAgent: string;
  createdAt: number;
  lastSeenAt: number;
  isCurrent: boolean;
}

export type LoginResponse =
  | {
      requiresTwoFactor: true;
      challengeToken: string;
    }
  | ({
      requiresTwoFactor?: false;
    } & AuthSessionState);

async function requestJson<T>(
  url: string,
  options: RequestInit = {},
): Promise<T> {
  const res = await fetch(url, {
    credentials: 'same-origin',
    ...options,
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...(options.headers || {}),
    },
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message =
      typeof data?.error === 'string'
        ? data.error
        : `Permintaan gagal (${res.status}).`;
    throw new Error(message);
  }
  return data as T;
}

export function fetchCurrentSession(): Promise<AuthSessionState> {
  return requestJson<AuthSessionState>('/api/auth/me', { method: 'GET' });
}

export function loginWithPassword(
  email: string,
  password: string,
): Promise<LoginResponse> {
  return requestJson<LoginResponse>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
}

export function verifyTwoFactorLogin(
  challengeToken: string,
  code: string,
): Promise<AuthSessionState> {
  return requestJson<AuthSessionState>('/api/auth/verify-2fa', {
    method: 'POST',
    body: JSON.stringify({ challengeToken, code }),
  });
}

export function registerAccount(
  name: string,
  email: string,
  password: string,
): Promise<AuthSessionState> {
  return requestJson<AuthSessionState>('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({ name, email, password }),
  });
}

export function logoutSession(csrfToken: string): Promise<{ ok: boolean }> {
  return requestJson<{ ok: boolean }>('/api/auth/logout', {
    method: 'POST',
    headers: { 'X-CSRF-Token': csrfToken },
    body: JSON.stringify({}),
  });
}

export function logoutAllSessions(csrfToken: string): Promise<{ ok: boolean }> {
  return requestJson<{ ok: boolean }>('/api/auth/logout-all', {
    method: 'POST',
    headers: { 'X-CSRF-Token': csrfToken },
    body: JSON.stringify({}),
  });
}

export function fetchActiveSessions(): Promise<{ sessions: ActiveSessionInfo[] }> {
  return requestJson<{ sessions: ActiveSessionInfo[] }>('/api/auth/sessions', {
    method: 'GET',
  });
}

export function revokeSessionById(
  sessionId: string,
  csrfToken: string,
): Promise<{ ok: boolean; revokedCurrent: boolean }> {
  return requestJson<{ ok: boolean; revokedCurrent: boolean }>(
    `/api/auth/sessions/${encodeURIComponent(sessionId)}`,
    {
      method: 'DELETE',
      headers: { 'X-CSRF-Token': csrfToken },
    },
  );
}

export function setupTotpTwoFactor(csrfToken: string): Promise<{
  secret: string;
  otpauthUrl: string;
  previewCode: string;
}> {
  return requestJson('/api/auth/2fa/setup', {
    method: 'POST',
    headers: { 'X-CSRF-Token': csrfToken },
    body: JSON.stringify({}),
  });
}

export function enableTotpTwoFactor(
  code: string,
  csrfToken: string,
): Promise<{ user: AuthUser }> {
  return requestJson('/api/auth/2fa/enable', {
    method: 'POST',
    headers: { 'X-CSRF-Token': csrfToken },
    body: JSON.stringify({ code }),
  });
}

export function disableTotpTwoFactor(
  password: string,
  csrfToken: string,
): Promise<{ user: AuthUser }> {
  return requestJson('/api/auth/2fa/disable', {
    method: 'POST',
    headers: { 'X-CSRF-Token': csrfToken },
    body: JSON.stringify({ password }),
  });
}
