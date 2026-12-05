export interface UserNotificationItem {
  id: string;
  message: string;
  imageId: string | null;
  createdAt: string;
  readAt: string | null;
  kind: string;
}

export type FetchNotificationsResult =
  | { kind: 'loaded'; items: UserNotificationItem[] }
  | { kind: 'unauthorized' }
  | { kind: 'error'; reason: 'network' | 'timeout' | 'service' }
  | { kind: 'cancelled' };

export type NotificationMutationResult =
  | { kind: 'ok' }
  | { kind: 'unauthorized' }
  | { kind: 'error'; reason: 'network' | 'timeout' | 'service' };

export interface NotificationsApiDeps {
  readToken: () => Promise<string | null>;
  request: (url: string, init: RequestInit) => Promise<Pick<Response, 'status' | 'json'>>;
  apiOrigin: string | undefined;
  allowHttp?: boolean;
  timeoutMs?: number;
  signal?: AbortSignal;
}

const REQUEST_TIMEOUT_MS = 10_000;
const PAGE_SIZE = 10;

function notificationsEndpoint(
  apiOrigin: string | undefined,
  allowHttp: boolean,
  suffix = '',
): string | null {
  try {
    const url = new URL(apiOrigin ?? '');
    const supported = url.protocol === 'https:' || (allowHttp && url.protocol === 'http:');
    if (!supported || url.username || url.password || url.pathname !== '/' || url.search || url.hash) {
      return null;
    }
    return `${url.origin}/api/users/notifications${suffix}`;
  } catch {
    return null;
  }
}

function parseNotification(raw: unknown): UserNotificationItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.id !== 'string' || !r.id.trim()) return null;
  const message = typeof r.message === 'string' ? r.message.trim() : '';
  if (!message) return null;
  return {
    id: r.id.trim(),
    message,
    imageId: typeof r.imageId === 'string' && r.imageId.trim() ? r.imageId.trim() : null,
    createdAt: typeof r.createdAt === 'string' ? r.createdAt : '',
    readAt: typeof r.readAt === 'string' && r.readAt.trim() ? r.readAt.trim() : null,
    kind: typeof r.kind === 'string' && r.kind.trim() ? r.kind.trim() : 'Warning',
  };
}

/** Fetches the authenticated user's notifications; never called for Guest. */
export async function fetchNotifications(
  deps: NotificationsApiDeps,
): Promise<FetchNotificationsResult> {
  if (deps.signal?.aborted) return { kind: 'cancelled' };
  const token = await deps.readToken();
  if (!token) return { kind: 'unauthorized' };

  const url = notificationsEndpoint(
    deps.apiOrigin,
    deps.allowHttp === true,
    `?pageNumber=1&pageSize=${PAGE_SIZE}`,
  );
  if (!url) return { kind: 'error', reason: 'service' };

  const controller = new AbortController();
  const cancel = () => controller.abort();
  deps.signal?.addEventListener('abort', cancel, { once: true });
  const deadline = setTimeout(cancel, deps.timeoutMs ?? REQUEST_TIMEOUT_MS);
  const aborted = (): FetchNotificationsResult =>
    deps.signal?.aborted ? { kind: 'cancelled' } : { kind: 'error', reason: 'timeout' };

  try {
    let response: Awaited<ReturnType<NotificationsApiDeps['request']>>;
    try {
      response = await deps.request(url, {
        method: 'GET',
        headers: { Accept: 'application/json', Authorization: `Bearer ${token}` },
        credentials: 'omit',
        redirect: 'error',
        signal: controller.signal,
      });
    } catch {
      return controller.signal.aborted ? aborted() : { kind: 'error', reason: 'network' };
    }

    if (controller.signal.aborted) return aborted();
    if (response.status === 401 || response.status === 403) return { kind: 'unauthorized' };
    if (response.status < 200 || response.status >= 300) return { kind: 'error', reason: 'service' };

    try {
      const payload = (await response.json()) as Record<string, unknown> | null;
      const rawItems = Array.isArray(payload?.items)
        ? payload.items
        : Array.isArray((payload?.data as Record<string, unknown> | undefined)?.items)
          ? ((payload?.data as Record<string, unknown>).items as unknown[])
          : [];
      const items = rawItems
        .map(parseNotification)
        .filter((item): item is UserNotificationItem => item !== null);
      return { kind: 'loaded', items };
    } catch {
      return { kind: 'error', reason: 'service' };
    }
  } finally {
    clearTimeout(deadline);
    deps.signal?.removeEventListener('abort', cancel);
  }
}

async function mutateNotifications(
  method: 'PUT' | 'DELETE',
  suffix: string,
  deps: NotificationsApiDeps,
): Promise<NotificationMutationResult> {
  const token = await deps.readToken();
  if (!token) return { kind: 'unauthorized' };

  const url = notificationsEndpoint(deps.apiOrigin, deps.allowHttp === true, suffix);
  if (!url) return { kind: 'error', reason: 'service' };

  const controller = new AbortController();
  const deadline = setTimeout(() => controller.abort(), deps.timeoutMs ?? REQUEST_TIMEOUT_MS);
  try {
    const response = await deps.request(url, {
      method,
      headers: { Accept: 'application/json', Authorization: `Bearer ${token}` },
      credentials: 'omit',
      redirect: 'error',
      signal: controller.signal,
    });
    if (response.status === 401 || response.status === 403) return { kind: 'unauthorized' };
    if (response.status < 200 || response.status >= 300) return { kind: 'error', reason: 'service' };
    return { kind: 'ok' };
  } catch {
    return controller.signal.aborted
      ? { kind: 'error', reason: 'timeout' }
      : { kind: 'error', reason: 'network' };
  } finally {
    clearTimeout(deadline);
  }
}

export function markNotificationRead(id: string, deps: NotificationsApiDeps): Promise<NotificationMutationResult> {
  return mutateNotifications('PUT', `/${encodeURIComponent(id)}/read`, deps);
}

export function markAllNotificationsRead(deps: NotificationsApiDeps): Promise<NotificationMutationResult> {
  return mutateNotifications('PUT', '/read', deps);
}

export function dismissAllNotifications(deps: NotificationsApiDeps): Promise<NotificationMutationResult> {
  return mutateNotifications('DELETE', '', deps);
}
