import { readCatalogBookmarks } from '@/features/catalog/catalogBookmarks';
import { localCatalogDetail } from '@/features/catalog/localCatalog';
import { fetchHistoryList } from '@/features/history/fetchHistoryList';
import { loadNotifications } from '@/features/notifications/notificationApi';
import { fetchAgriculturalProfiles } from '@/features/profiles/fetchAgriculturalProfiles';
import type { AccountDependencies } from './accountApi';

export type AccountOverview = {
  scans: number | null;
  saved: number | null;
  profiles: number | null;
  unread: number | 'some' | null;
};

export async function loadAccountOverview(deps: AccountDependencies): Promise<AccountOverview> {
  const [history, bookmarks, profiles, notifications] = await Promise.allSettled([
    fetchHistoryList({ ...deps, pageSize: 1 }),
    readCatalogBookmarks(),
    fetchAgriculturalProfiles(deps),
    loadNotifications(1, deps),
  ]);

  const historyPage = history.status === 'fulfilled' && history.value.kind === 'loaded' ? history.value : null;
  const notificationsPage = notifications.status === 'fulfilled' && notifications.value.kind === 'loaded'
    ? notifications.value : null;
  const unread = notificationsPage?.items.filter(item => item.readAt === null).length ?? 0;

  return {
    scans: historyPage && Number.isSafeInteger(historyPage.totalCount) && historyPage.totalCount >= 0
      ? historyPage.totalCount : null,
    saved: bookmarks.status === 'fulfilled'
      ? bookmarks.value.filter(({ category, id }) => localCatalogDetail(category, id).kind === 'loaded').length : null,
    profiles: profiles.status === 'fulfilled' && profiles.value.kind === 'loaded' ? profiles.value.profiles.length : null,
    unread: notificationsPage && notificationsPage.totalPages <= 1 ? unread : unread > 0 ? 'some' : null,
  };
}
