import { authorized, type AccountDependencies, type AccountFailure } from '../account/accountApi.ts';

export type NotificationItem = { id: string; message: string; imageId: string | null; createdAt: string; readAt: string | null; kind: string };
export type NotificationPage = { kind: 'loaded'; items: NotificationItem[]; pageNumber: number; totalPages: number };
export type NotificationResult = NotificationPage | AccountFailure;
const unavailable = { kind: 'error', error: 'service' } as const;
const pageSize = 10;
const guid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const validDate = (value: unknown): value is string => typeof value === 'string' && Number.isFinite(Date.parse(value));

function parseItem(value: unknown): NotificationItem | null {
  if (!value || typeof value !== 'object') return null;
  const item = value as Record<string, unknown>;
  if (typeof item.id !== 'string' || !guid.test(item.id)
    || typeof item.message !== 'string' || !item.message.trim()
    || !validDate(item.createdAt) || (item.readAt !== null && !validDate(item.readAt))
    || (item.imageId !== null && (typeof item.imageId !== 'string' || !guid.test(item.imageId)))
    || typeof item.kind !== 'string') return null;
  return { id: item.id, message: item.message, imageId: item.imageId as string | null,
    createdAt: item.createdAt, readAt: item.readAt as string | null, kind: item.kind };
}

export async function loadNotifications(page: number, deps: AccountDependencies): Promise<NotificationResult> {
  if (!Number.isSafeInteger(page) || page < 1) return unavailable;
  return authorized<NotificationResult>(deps, async ({ request }) => {
    const response = await request(`/api/users/notifications?pageNumber=${page}&pageSize=${pageSize}`);
    if (response.status === 401) return { kind: 'expired' };
    if (response.status !== 200) return unavailable;
    const body = await response.json() as Record<string, unknown> | null;
    if (!body || !Array.isArray(body.items) || body.items.length > pageSize
      || body.pageNumber !== page || body.pageSize !== pageSize
      || !Number.isSafeInteger(body.totalCount) || (body.totalCount as number) < 0
      || !Number.isSafeInteger(body.totalPages) || body.totalPages !== Math.ceil((body.totalCount as number) / pageSize)) return unavailable;
    const items = body.items.map(parseItem);
    if (items.some(item => item === null)) return unavailable;
    return { kind: 'loaded', items: items as NotificationItem[], pageNumber: page, totalPages: body.totalPages as number };
  });
}

export async function updateAllNotifications(dismiss: boolean, deps: AccountDependencies): Promise<{ kind: 'updated' } | AccountFailure> {
  return authorized(deps, async ({ request }) => {
    const response = await request(`/api/users/notifications${dismiss ? '' : '/read'}`, dismiss ? 'DELETE' : 'PUT');
    if (response.status === 401) return { kind: 'expired' } as const;
    return response.status === 204 ? { kind: 'updated' } as const : unavailable;
  });
}

export async function markNotificationRead(id: string, deps: AccountDependencies): Promise<{ kind: 'updated' } | AccountFailure> {
  if (!guid.test(id)) return unavailable;
  return authorized(deps, async ({ request }) => {
    const response = await request(`/api/users/notifications/${encodeURIComponent(id)}/read`, 'PUT');
    if (response.status === 401) return { kind: 'expired' } as const;
    return response.status === 204 ? { kind: 'updated' } as const : unavailable;
  });
}

export async function dismissNotification(id: string, deps: AccountDependencies): Promise<{ kind: 'updated' } | AccountFailure> {
  if (!guid.test(id)) return unavailable;
  return authorized(deps, async ({ request }) => {
    const response = await request(`/api/users/notifications/${encodeURIComponent(id)}`, 'DELETE');
    if (response.status === 401) return { kind: 'expired' } as const;
    return response.status === 204 ? { kind: 'updated' } as const : unavailable;
  });
}
