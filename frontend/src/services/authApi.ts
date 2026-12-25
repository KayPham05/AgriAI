import { sessionFetch, getSessionIssue, clearSessionIssue } from './sessionFetch';
export interface AuthUser {
  id: string;
  fullName: string;
  email: string;
  role: string;
  createdAt: string;
  avatarUrl?: string | null;
  requiresPasswordSetup?: boolean;
}

export interface AuthSession {
  token: string;
  user: AuthUser;
}

export interface EmailChallenge {
  challengeId: string;
}

export type LoginResult = AuthSession | EmailChallenge;
export class GoogleLinkPasswordRequiredError extends Error {}

export interface LoginCredentials {
  email: string;
  password: string;
}

export interface RegisterCredentials extends LoginCredentials {
  fullName: string;
}

const AUTH_STORAGE_KEY = 'leafai_auth_session';
const configuredBaseUrl = process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/$/, '') ?? '';

function getErrorMessage(body: unknown, fallback: string): string {
  if (!body || typeof body !== 'object') return fallback;

  const response = body as { message?: unknown; errors?: Array<{ error?: unknown }> };
  if (response.message === 'Invalid email or password.') {
    return 'Email hoặc mật khẩu không chính xác.';
  }
  if (typeof response.message === 'string' && response.message.includes('already exists')) {
    return 'Email này đã được sử dụng. Vui lòng đăng nhập hoặc chọn email khác.';
  }
  if (Array.isArray(response.errors) && typeof response.errors[0]?.error === 'string') {
    return response.errors[0].error;
  }
  return typeof response.message === 'string' ? response.message : fallback;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await sessionFetch(`${configuredBaseUrl}${path}`, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        ...init?.headers,
      },
    });
  } catch {
    throw new Error('Không thể kết nối máy chủ. Vui lòng kiểm tra kết nối và thử lại.');
  }

  const body = (await response.json().catch(() => null)) as unknown;
  if (!response.ok) {
    if (
      path === '/api/auth/google' &&
      response.status === 409 &&
      (body as { code?: string } | null)?.code === 'GOOGLE_LINK_PASSWORD_REQUIRED'
    ) {
      throw new GoogleLinkPasswordRequiredError(
        getErrorMessage(body, 'Nhập mật khẩu AgriAI để liên kết Google.'),
      );
    }
    throw new Error(getErrorMessage(body, 'Yêu cầu chưa thể hoàn tất. Vui lòng thử lại.'));
  }

  return body as T;
}

export function login(credentials: LoginCredentials): Promise<LoginResult> {
  return request<LoginResult>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify(credentials),
  });
}

export function loginWithGoogle(
  credential: string,
  currentPassword?: string,
): Promise<LoginResult> {
  return request('/api/auth/google', {
    method: 'POST',
    body: JSON.stringify({ credential, currentPassword }),
  });
}

export function verifyEmailLogin(challengeId: string, code: string): Promise<AuthSession> {
  return request('/api/auth/two-factor/login', {
    method: 'POST',
    body: JSON.stringify({ challengeId, code }),
  });
}

export function resendEmailLogin(challengeId: string): Promise<EmailChallenge> {
  return request('/api/auth/two-factor/login/resend', {
    method: 'POST',
    body: JSON.stringify({ challengeId }),
  });
}

export function getEmailTwoFactor(
  token: string,
  signal: AbortSignal,
): Promise<{ enabled: boolean }> {
  return request('/api/auth/two-factor', { signal, headers: { Authorization: `Bearer ${token}` } });
}

export function startEmailTwoFactor(token: string, enabled: boolean): Promise<EmailChallenge> {
  return request(`/api/auth/two-factor/setup?enabled=${enabled}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function verifyEmailTwoFactor(
  token: string,
  challengeId: string,
  code: string,
  enabled: boolean,
): Promise<void> {
  await request(`/api/auth/two-factor/setup/verify?enabled=${enabled}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify({ challengeId, code }),
  });
}

export function resendEmailTwoFactor(
  token: string,
  challengeId: string,
  enabled: boolean,
): Promise<EmailChallenge> {
  return request(`/api/auth/two-factor/setup/resend?enabled=${enabled}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify({ challengeId }),
  });
}

export function register(credentials: RegisterCredentials): Promise<AuthSession> {
  return request<AuthSession>('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify(credentials),
  });
}

export async function setInitialPassword(
  token: string,
  newPassword: string,
  confirmPassword: string,
): Promise<void> {
  await request('/api/users/set-initial-password', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify({ newPassword, confirmPassword }),
    signal: AbortSignal.timeout(10000),
  });
}

export async function requestPasswordReset(email: string): Promise<void> {
  await request('/api/auth/forgot-password', {
    method: 'POST',
    body: JSON.stringify({ email }),
  });
}

export async function resetPassword(code: string, password: string): Promise<void> {
  await request('/api/auth/reset-password', {
    method: 'POST',
    body: JSON.stringify({ code, password }),
  });
}

export async function verifyPasswordResetCode(code: string): Promise<void> {
  await request('/api/auth/reset-password/verify', {
    method: 'POST',
    body: JSON.stringify({ code }),
  });
}

export function saveAuthSession(session: AuthSession, remember: boolean): void {
  clearAuthSession();
  const storage = remember ? localStorage : sessionStorage;
  storage.setItem(AUTH_STORAGE_KEY, JSON.stringify(session));
}

export function clearAuthSession(): void {
  clearSessionIssue();
  localStorage.removeItem(AUTH_STORAGE_KEY);
  sessionStorage.removeItem(AUTH_STORAGE_KEY);
}

export function updateStoredAuthUser(user: AuthUser): void {
  for (const storage of [localStorage, sessionStorage]) {
    try {
      const serialized = storage.getItem(AUTH_STORAGE_KEY);
      if (!serialized) continue;
      const session = JSON.parse(serialized) as AuthSession;
      if (session.user.id === user.id) {
        storage.setItem(AUTH_STORAGE_KEY, JSON.stringify({ ...session, user }));
      }
    } catch {
      // A stale local cache must not turn a successful account update into a failed save.
    }
  }
}

export async function restoreAuthSession(): Promise<AuthSession | null> {
  const serialized =
    localStorage.getItem(AUTH_STORAGE_KEY) ?? sessionStorage.getItem(AUTH_STORAGE_KEY);
  if (!serialized) return null;

  try {
    const session = JSON.parse(serialized) as AuthSession;
    if (!session.token) throw new Error('Missing token');

    const user = await request<AuthUser>('/api/auth/me', {
      headers: { Authorization: `Bearer ${session.token}` },
    });
    return { token: session.token, user };
  } catch {
    if (getSessionIssue()) return null;
    clearAuthSession();
    return null;
  }
}

export async function revokeSession(token: string): Promise<void> {
  const response = await sessionFetch(`${configuredBaseUrl}/api/auth/logout`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok && response.status !== 401) {
    throw new Error('Chưa thể thu hồi phiên đăng nhập. Vui lòng thử lại.');
  }
}
