import { apiFetchJson, type ApiFetchOptions } from './apiError';

export type UserRole = 'Owner' | 'Admin' | 'Editor' | 'Author';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  totpEnabled: boolean;
  createdAt?: number;
}

export interface ManagedUser extends AuthUser {
  createdAt: number;
  activeSessionsCount: number;
}

export function roleLabel(role: string): string {
  if (role === 'Owner') return 'Pemilik';
  if (role === 'Admin') return 'Admin';
  if (role === 'Editor') return 'Editor';
  return 'Penulis';
}

export function canManageUsers(role: string): boolean {
  return role === 'Owner' || role === 'Admin';
}

export function canManageAllPosts(role: string): boolean {
  return role === 'Owner' || role === 'Admin' || role === 'Editor';
}

export function canManageTags(role: string): boolean {
  return role === 'Owner' || role === 'Admin' || role === 'Editor';
}

export function canManageOrders(role: string): boolean {
  return role === 'Owner' || role === 'Admin' || role === 'Editor';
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

function requestJson<T>(
  url: string,
  options: ApiFetchOptions = {},
): Promise<T> {
  return apiFetchJson<T>(url, {
    credentials: 'include',
    ...options,
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...(options.headers || {}),
    },
  });
}

export interface AuthConfig {
  demoLoginEnabled: boolean;
  publicRegisterEnabled: boolean;
}

export function fetchAuthConfig(): Promise<AuthConfig> {
  return requestJson<AuthConfig>('/api/auth/config', {
    method: 'GET',
    skipAuthHandler: true,
  });
}

export function fetchCurrentSession(): Promise<AuthSessionState> {
  return requestJson<AuthSessionState>('/api/auth/me', {
    method: 'GET',
    skipAuthHandler: true,
  });
}

export function updateOwnProfile(
  payload: { name: string },
  csrfToken: string,
): Promise<{ user: AuthUser }> {
  return requestJson<{ user: AuthUser }>('/api/auth/profile', {
    method: 'PATCH',
    headers: { 'X-CSRF-Token': csrfToken },
    body: JSON.stringify(payload),
  });
}

export function loginWithPassword(
  email: string,
  password: string,
): Promise<LoginResponse> {
  return requestJson<LoginResponse>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
    skipAuthHandler: true,
  });
}

export function loginWithDemoAccount(): Promise<LoginResponse> {
  return requestJson<LoginResponse>('/api/auth/demo', {
    method: 'POST',
    body: JSON.stringify({}),
    skipAuthHandler: true,
  });
}

export function verifyTwoFactorLogin(
  challengeToken: string,
  code: string,
): Promise<AuthSessionState> {
  return requestJson<AuthSessionState>('/api/auth/verify-2fa', {
    method: 'POST',
    body: JSON.stringify({ challengeToken, code }),
    skipAuthHandler: true,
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
    skipAuthHandler: true,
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

export function fetchUsers(): Promise<{ users: ManagedUser[] }> {
  return requestJson<{ users: ManagedUser[] }>('/api/users', { method: 'GET' });
}

export function createUserAccount(
  payload: {
    name: string;
    email: string;
    password: string;
    role: UserRole;
  },
  csrfToken: string,
): Promise<{ user: ManagedUser }> {
  return requestJson<{ user: ManagedUser }>('/api/users', {
    method: 'POST',
    headers: { 'X-CSRF-Token': csrfToken },
    body: JSON.stringify(payload),
  });
}

export function updateUserAccount(
  userId: string,
  payload: {
    name?: string;
    role?: UserRole;
    password?: string;
  },
  csrfToken: string,
): Promise<{ user: ManagedUser }> {
  return requestJson<{ user: ManagedUser }>(
    `/api/users/${encodeURIComponent(userId)}`,
    {
      method: 'PATCH',
      headers: { 'X-CSRF-Token': csrfToken },
      body: JSON.stringify(payload),
    },
  );
}

export function deleteUserAccount(
  userId: string,
  csrfToken: string,
): Promise<{ ok: boolean }> {
  return requestJson<{ ok: boolean }>(
    `/api/users/${encodeURIComponent(userId)}`,
    {
      method: 'DELETE',
      headers: { 'X-CSRF-Token': csrfToken },
    },
  );
}
