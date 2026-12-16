export type AccountProfile = {
  id: string;
  fullName: string;
  email: string;
  avatarUri: string | null;
  avatarUnavailable: boolean;
};

export type AccountFailure = { kind: 'expired' | 'unsupported' | 'cancelled' }
  | { kind: 'error'; error: 'network' | 'timeout' | 'service' | 'storage' };
export type AccountResult = { kind: 'loaded'; profile: AccountProfile } | AccountFailure;
export type SignOutResult = { kind: 'signed-out'; serverConfirmed: boolean }
  | { kind: 'error'; error: 'storage' };
export type AccountDependencies = {
  apiOrigin: string | undefined;
  allowHttp?: boolean;
  readToken: () => Promise<string | null>;
  clearToken: () => Promise<void>;
  request: (url: string, init: RequestInit) => Promise<Response>;
  signal?: AbortSignal;
  timeoutMs?: number;
};

const unavailable = { kind: 'error', error: 'service' } as const;
const MAX_AVATAR_BYTES = 15 * 1024 * 1024;
const REQUEST_TIMEOUT_MS = 10_000;
type AuthorizedRequest = { origin: string; request: (path: string, method?: string, body?: object | FormData) => Promise<Response> };

export function apiOrigin(value: string | undefined, allowHttp: boolean): string | null {
  try {
    const url = new URL(value ?? '');
    if (url.protocol !== 'https:' && !(allowHttp && url.protocol === 'http:')) return null;
    if (url.username || url.password || url.pathname !== '/' || url.search || url.hash) return null;
    return url.origin;
  } catch { return null; }
}

export async function authorized<T>(deps: AccountDependencies, operation: (context: AuthorizedRequest) => Promise<T>): Promise<T | AccountFailure> {
  if (deps.signal?.aborted) return { kind: 'cancelled' };
  let token: string | null;
  try { token = await deps.readToken(); } catch { return { kind: 'error', error: 'storage' }; }
  if (deps.signal?.aborted) return { kind: 'cancelled' };
  if (!token) return { kind: 'expired' };
  const origin = apiOrigin(deps.apiOrigin, deps.allowHttp === true);
  if (!origin) return unavailable;
  const controller = new AbortController();
  const cancel = () => controller.abort();
  deps.signal?.addEventListener('abort', cancel, { once: true });
  const timer = setTimeout(cancel, deps.timeoutMs ?? REQUEST_TIMEOUT_MS);
  let networkFailed = false;
  const aborted = (): AccountFailure => deps.signal?.aborted
    ? { kind: 'cancelled' } : { kind: 'error', error: 'timeout' };
  try {
    const result = await operation({ origin, request: async (path, method = 'GET', body) => {
      if (controller.signal.aborted) throw new Error('Request cancelled');
      try {
        return await deps.request(`${origin}${path}`, {
          method, headers: { Accept: 'application/json, image/jpeg, image/png', Authorization: `Bearer ${token}`,
            ...(body && !(body instanceof FormData) ? { 'Content-Type': 'application/json' } : {}) },
          ...(body ? { body: body instanceof FormData ? body : JSON.stringify(body) } : {}),
          credentials: 'omit', redirect: 'error', cache: 'no-store', signal: controller.signal,
        });
      } catch (error) { networkFailed = true; throw error; }
    } });
    return controller.signal.aborted ? aborted() : result;
  } catch {
    return controller.signal.aborted ? aborted() : networkFailed ? { kind: 'error', error: 'network' } : unavailable;
  } finally {
    clearTimeout(timer);
    deps.signal?.removeEventListener('abort', cancel);
  }
}

function avatarPath(value: unknown, origin: string): string | null {
  if (typeof value !== 'string') return null;
  try {
    const url = new URL(value, origin);
    if (url.origin !== origin || url.username || url.password || url.search || url.hash) return null;
    if (!url.pathname.startsWith('/api/users/avatar/') || !url.pathname.slice('/api/users/avatar/'.length)) return null;
    return url.pathname;
  } catch { return null; }
}

function base64(bytes: Uint8Array): string {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const chunks: string[] = [];
  let chunk = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const value = (bytes[i] << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0);
    chunk += alphabet[(value >>> 18) & 63] + alphabet[(value >>> 12) & 63]
      + (i + 1 < bytes.length ? alphabet[(value >>> 6) & 63] : '=')
      + (i + 2 < bytes.length ? alphabet[value & 63] : '=');
    if (chunk.length >= 8192) { chunks.push(chunk); chunk = ''; }
  }
  return chunks.join('') + chunk;
}

export async function loadAccount(userId: string, deps: AccountDependencies): Promise<AccountResult> {
  return authorized<AccountResult>(deps, async ({ origin, request }) => {
    const response = await request('/api/users/profile');
    if (response.status === 401) return { kind: 'expired' };
    if (response.status !== 200) return unavailable;
    const body: unknown = await response.json();
    if (!body || typeof body !== 'object' || !('id' in body) || body.id !== userId || !('role' in body)) return unavailable;
    if (body.role === 'Admin') return { kind: 'unsupported' };
    if (body.role !== 'User') return unavailable;
    if ('isActive' in body && body.isActive === false) return { kind: 'expired' };
    if (!('isActive' in body) || body.isActive !== true
      || !('fullName' in body) || typeof body.fullName !== 'string' || !body.fullName.trim()
      || !('email' in body) || typeof body.email !== 'string' || !body.email.trim()) return unavailable;
    const profile: AccountProfile = {
      id: userId, fullName: body.fullName.trim(), email: body.email,
      avatarUri: null, avatarUnavailable: false,
    };
    const avatarUrl = 'avatarUrl' in body ? body.avatarUrl : null;
    if (!avatarUrl) return { kind: 'loaded', profile };
    const path = avatarPath(avatarUrl, origin);
    if (!path) return { kind: 'loaded', profile: { ...profile, avatarUnavailable: true } };
    try {
      const image = await request(path);
      if (image.status === 401) return { kind: 'expired' };
      const mime = image.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase();
      const length = Number(image.headers.get('Content-Length'));
      if (image.status !== 200 || (mime !== 'image/png' && mime !== 'image/jpeg') || length > MAX_AVATAR_BYTES) {
        return { kind: 'loaded', profile: { ...profile, avatarUnavailable: true } };
      }
      const bytes = new Uint8Array(await image.arrayBuffer());
      if (!bytes.length || bytes.length > MAX_AVATAR_BYTES) return { kind: 'loaded', profile: { ...profile, avatarUnavailable: true } };
      return { kind: 'loaded', profile: { ...profile, avatarUri: `data:${mime};base64,${base64(bytes)}` } };
    } catch { return { kind: 'loaded', profile: { ...profile, avatarUnavailable: true } }; }
  });
}

export async function signOutAccount(deps: AccountDependencies): Promise<SignOutResult> {
  const remote = await authorized(deps, async ({ request }) => {
    const response = await request('/api/auth/logout', 'POST');
    return response.status === 204;
  });
  try { await deps.clearToken(); } catch { return { kind: 'error', error: 'storage' }; }
  return { kind: 'signed-out', serverConfirmed: remote === true };
}

export type SettingsFailure = AccountFailure
  | { kind: 'invalid'; message: string }
  | { kind: 'error'; error: 'rejected' | 'conflict' | 'rate-limited' };
export type SettingsResult<T> = T | SettingsFailure;
export type AccountChallenge = { purpose: 'password-change'; challengeId?: string }
  | { purpose: 'two-factor'; enabled: boolean; challengeId?: string };
export type PasswordChangeInput = {
  currentPassword: string; newPassword: string; confirmPassword: string;
  verificationChallengeId: string; verificationCode: string;
};
const invalid = (message: string): SettingsFailure => ({ kind: 'invalid', message });

function actionFailure(status: number): SettingsFailure {
  if (status === 401) return { kind: 'expired' };
  if (status === 400 || status === 413 || status === 415) return { kind: 'error', error: 'rejected' };
  if (status === 409) return { kind: 'error', error: 'conflict' };
  if (status === 429) return { kind: 'error', error: 'rate-limited' };
  return unavailable;
}

function currentProfile(body: unknown, userId: string): body is { fullName: string; avatarUrl?: string } {
  return Boolean(body && typeof body === 'object' && 'id' in body && body.id === userId
    && 'role' in body && body.role === 'User' && 'isActive' in body && body.isActive === true
    && 'fullName' in body && typeof body.fullName === 'string' && body.fullName.trim());
}

export async function updateAccountName(userId: string, fullName: string, deps: AccountDependencies): Promise<SettingsResult<{kind:'saved';fullName:string}>> {
  const name = fullName.trim();
  if (!name || name.length > 60) return invalid('Họ và tên cần từ 1 đến 60 ký tự.');
  return authorized(deps, async ({request}) => {
    const response = await request('/api/users/profile', 'PUT', {fullName:name});
    if (response.status !== 200) return actionFailure(response.status);
    const body: unknown = await response.json();
    return currentProfile(body,userId) ? {kind:'saved' as const,fullName:body.fullName} : unavailable;
  });
}

export async function uploadAccountAvatar(userId: string, file: {size:number;type:string;body:FormData}, deps: AccountDependencies): Promise<SettingsResult<{kind:'uploaded'}>> {
  if (!Number.isFinite(file.size) || file.size < 1 || file.size > MAX_AVATAR_BYTES || !['image/jpeg','image/png'].includes(file.type)) {
    return invalid('Chọn một ảnh JPEG hoặc PNG từ 1 byte đến 15 MiB.');
  }
  return authorized(deps, async ({request}) => {
    const response = await request('/api/users/avatar','POST',file.body);
    if (response.status !== 200) return actionFailure(response.status);
    const body: unknown = await response.json();
    return currentProfile(body,userId) && typeof body.avatarUrl === 'string' && body.avatarUrl.startsWith('/api/users/avatar/')
      ? {kind:'uploaded' as const} : unavailable;
  });
}

export async function getAccountSecurity(deps: AccountDependencies): Promise<SettingsResult<{kind:'security';enabled:boolean}>> {
  return authorized(deps, async ({request}) => {
    const response = await request('/api/auth/two-factor');
    if (response.status !== 200) return actionFailure(response.status);
    const body: unknown = await response.json();
    return body && typeof body === 'object' && 'enabled' in body && typeof body.enabled === 'boolean'
      ? {kind:'security' as const,enabled:body.enabled} : unavailable;
  });
}

export async function issueAccountChallenge(input: AccountChallenge, deps: AccountDependencies): Promise<SettingsResult<{kind:'challenge';challengeId:string}>> {
  return authorized(deps, async ({request}) => {
    const base = input.purpose === 'password-change' ? '/api/users/change-password/code' : '/api/auth/two-factor/setup';
    const path = base + (input.challengeId ? '/resend' : '') + (input.purpose === 'two-factor' ? `?enabled=${input.enabled}` : '');
    const response = await request(path,'POST',input.challengeId ? {challengeId:input.challengeId} : undefined);
    if (response.status !== 200) return actionFailure(response.status);
    const body: unknown = await response.json();
    return body && typeof body === 'object' && 'challengeId' in body && typeof body.challengeId === 'string'
      && body.challengeId.trim() && body.challengeId !== input.challengeId
      ? {kind:'challenge' as const,challengeId:body.challengeId} : unavailable;
  });
}

export async function verifyAccountTwoFactor(input: {enabled:boolean;challengeId:string;code:string}, deps: AccountDependencies): Promise<SettingsResult<{kind:'verified'}>> {
  if (!input.challengeId || !/^[0-9]{8}$/.test(input.code)) return invalid('Nhập đủ mã xác minh 8 chữ số.');
  return authorized(deps, async ({request}) => {
    const response = await request(`/api/auth/two-factor/setup/verify?enabled=${input.enabled}`,'POST',{
      challengeId:input.challengeId,code:input.code,
    });
    return response.status === 204 ? {kind:'verified' as const} : actionFailure(response.status);
  });
}

export async function changeAccountPassword(input: PasswordChangeInput, deps: AccountDependencies): Promise<SettingsResult<{kind:'password-changed'}>> {
  const {currentPassword,newPassword,confirmPassword,verificationChallengeId,verificationCode} = input;
  if (!currentPassword.trim() || !newPassword.trim() || newPassword.length < 6 || newPassword === currentPassword
    || confirmPassword !== newPassword || !verificationChallengeId || !/^[0-9]{8}$/.test(verificationCode)) {
    return invalid('Kiểm tra mật khẩu hiện tại, mật khẩu mới (ít nhất 6 ký tự, khác mật khẩu cũ), nhập lại và mã 8 chữ số.');
  }
  // BCrypt credentials must fit its UTF-8 byte limit, including non-ASCII input.
  const utf8Length = (value:string) => encodeURIComponent(value).replace(/%[A-F\d]{2}|./g,'x').length;
  try {
    if (utf8Length(newPassword) > 72 || utf8Length(currentPassword) > 72) return invalid('Mật khẩu không được vượt quá 72 byte UTF-8.');
  } catch { return invalid('Mật khẩu chứa ký tự không hợp lệ.'); }
  return authorized(deps, async ({request}) => {
    const response = await request('/api/users/change-password','POST',{
      currentPassword,newPassword,confirmPassword,verificationChallengeId,verificationCode,
    });
    return response.status === 204 ? {kind:'password-changed' as const} : actionFailure(response.status);
  });
}
