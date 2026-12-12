import { useCallback, useEffect, useRef, useState } from 'react';
import { catalogRequest, type CatalogPage } from '@/services/knowledgeApi';
import type { NotificationItem } from '@/types';

interface UserNotification {
  kind?: string;
  id: string;
  message: string;
  imageId: string | null;
  createdAt: string;
  readAt: string | null;
}

export function useUserNotifications(token: string | undefined, open: boolean, unreadOnly = false) {
  const [result, setResult] = useState<{
    token: string;
    page: CatalogPage<UserNotification>;
  } | null>(null);
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(false);
  const mutation = useRef<AbortController | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const reload = useCallback(() => setRevision((value) => value + 1), []);
  const refresh = useCallback(() => {
    setError('');
    reload();
  }, [reload]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: changing accounts resets private cached data and pagination.
  useEffect(() => {
    setBusy(false);
    setResult(null);
    setPage(1);
    setError('');
    setLoading(false);
    return () => {
      mutation.current?.abort();
      mutation.current = null;
    };
  }, [token]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: revision refreshes the server data after a mutation or retry.
  useEffect(() => {
    if (!token || !open) return;
    const controller = new AbortController();
    setLoading(true);
    catalogRequest<CatalogPage<UserNotification>>(
      `/api/users/notifications?pageNumber=${page}&pageSize=10${unreadOnly ? '&unreadOnly=true' : ''}`,
      { token, signal: controller.signal },
    )
      .then((data) => {
        if (controller.signal.aborted) return;
        if (page > Math.max(1, data.totalPages)) setPage(Math.max(1, data.totalPages));
        else setResult({ token, page: data });
      })
      .catch((failure) => {
        if (!controller.signal.aborted)
          setError(failure instanceof Error ? failure.message : 'Không thể tải thông báo.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [token, open, page, revision, unreadOnly]);

  async function update(dismiss: boolean, ids?: string[]) {
    if (!token || mutation.current || ids?.length === 0) return false;
    const controller = new AbortController();
    mutation.current = controller;
    setBusy(true);
    setError('');
    const method = dismiss ? 'DELETE' : 'PUT';
    const paths = ids?.map((id) => `/${encodeURIComponent(id)}${dismiss ? '' : '/read'}`) ?? [
      dismiss ? '' : '/read',
    ];
    const outcomes = await Promise.allSettled(
      paths.map((path) =>
        catalogRequest(`/api/users/notifications${path}`, {
          token,
          method,
          signal: controller.signal,
        }),
      ),
    );
    if (controller.signal.aborted) return false;
    mutation.current = null;
    setBusy(false);
    const failure = outcomes.find((outcome) => outcome.status === 'rejected');
    if (!failure) {
      const readAt = new Date().toISOString();
      setResult((current) => {
        if (current?.token !== token) return current;
        const affected = (id: string) => !ids || ids.includes(id);
        const items =
          dismiss || unreadOnly
            ? current.page.items.filter((item) => !affected(item.id))
            : current.page.items.map((item) =>
                affected(item.id) && !item.readAt ? { ...item, readAt } : item,
              );
        const totalCount = unreadOnly
          ? ids
            ? Math.max(0, current.page.totalCount - (current.page.items.length - items.length))
            : 0
          : current.page.totalCount;
        return { ...current, page: { ...current.page, items, totalCount } };
      });
    }
    reload();
    if (failure) {
      setError(
        failure.reason instanceof Error ? failure.reason.message : 'Không thể cập nhật thông báo.',
      );
      return false;
    }
    return true;
  }

  const data = result?.token === token ? result?.page : null;
  const notifications: NotificationItem[] = (data?.items ?? []).map((item) => ({
    id: item.id,
    title:
      item.kind === 'AccountRestored'
        ? 'Tài khoản đã được khôi phục'
        : item.imageId
          ? 'Cảnh báo về ảnh tải lên'
          : 'Cảnh báo từ quản trị viên',
    description: item.message,
    timestamp: new Date(item.createdAt).toLocaleString('vi-VN'),
    read: Boolean(item.readAt),
    type: item.kind === 'AccountRestored' ? 'success' : 'warning',
  }));
  return {
    notifications,
    loading,
    busy,
    error,
    refresh,
    update,
    markAllRead: () => update(false),
    clearAll: () => update(true),
    page,
    totalPages: data?.totalPages ?? 0,
    totalCount: data?.totalCount ?? notifications.length,
    setPage,
  };
}
