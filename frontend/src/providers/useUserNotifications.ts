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
  const mutation = useRef<{ controller: AbortController; tail: Promise<boolean> } | null>(null);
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
      mutation.current?.controller.abort();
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

  async function applyUpdate(token: string, signal: AbortSignal, dismiss: boolean, ids?: string[]) {
    if (signal.aborted) return false;
    const method = dismiss ? 'DELETE' : 'PUT';
    const paths = ids?.map((id) => `/${encodeURIComponent(id)}${dismiss ? '' : '/read'}`) ?? [
      dismiss ? '' : '/read',
    ];
    const outcomes = await Promise.allSettled(
      paths.map((path) =>
        catalogRequest(`/api/users/notifications${path}`, {
          token,
          method,
          signal,
        }),
      ),
    );
    if (signal.aborted) return false;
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
    if (failure) {
      setError(
        failure.reason instanceof Error ? failure.reason.message : 'Không thể cập nhật thông báo.',
      );
      return false;
    }
    return true;
  }

  function update(dismiss: boolean, ids?: string[]) {
    if (!token || ids?.length === 0) return Promise.resolve(false);
    const queue = mutation.current ?? {
      controller: new AbortController(),
      tail: Promise.resolve(true),
    };
    mutation.current = queue;
    setBusy(true);
    setError('');
    const request = queue.tail.then(() =>
      applyUpdate(token, queue.controller.signal, dismiss, ids),
    );
    queue.tail = request;
    return request.finally(() => {
      if (mutation.current !== queue || queue.tail !== request) return;
      mutation.current = null;
      setBusy(false);
      reload();
    });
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
