import { fetch } from 'expo/fetch';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';

import type { FilterOption } from '@/components/ui/FilterSheet';
import { useStartupSession } from '@/features/auth/StartupSession';
import { fetchHistoryList, type HistoryListItem } from '@/features/history/fetchHistoryList';
import { usePredictionDeletion } from '@/features/history/PredictionDeletion';
import { HistoryScreen } from '@/features/history/screens/HistoryScreen';
import { fetchAgriculturalProfiles } from '@/features/profiles/fetchAgriculturalProfiles';
import { useRealtimeVersion } from '@/features/realtime/RealtimeEventsProvider';
import { sessionToken } from '@/lib/storage/sessionToken';

export default function HistoryRoute() {
  const { session } = useStartupSession();
  return <HistoryContent key={session.status === 'user' ? session.userId : session.status} isUser={session.status === 'user'} />;
}

function HistoryContent({ isUser }: { isUser: boolean }) {
  const deletion = usePredictionDeletion();
  const [items, setItems] = useState<HistoryListItem[]>([]);
  const [pageNumber, setPageNumber] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(isUser);
  const [totalCount, setTotalCount] = useState<number>();
  const profileTotals = useRef(new Map<string, number>());
  // Keep just the previous view so Undo can restore its rows while the server refreshes.
  const previousView = useRef<{ profiles: readonly string[]; items: HistoryListItem[]; total?: number } | null>(null);
  const [error, setError] = useState<string>();
  const [selectedProfiles, setSelectedProfiles] = useState<string[]>([]);
  const [profileOptions, setProfileOptions] = useState<FilterOption[]>([]);
  const [reloadTick, setReloadTick] = useState(0);
  const predictionsVersion = useRealtimeVersion('predictions');
  const profilesVersion = useRealtimeVersion('profiles');

  const committed = deletion?.entries.filter(entry => entry.phase === 'deleted').length ?? 0;
  const lastCommitted = useRef(committed);
  useEffect(() => {
    if (lastCommitted.current === committed) return;
    lastCommitted.current = committed;
    previousView.current = null;
    setPageNumber(1);
    setReloadTick(tick => tick + 1);
  }, [committed]);

  useEffect(() => {
    if (!isUser) return;
    const controller = new AbortController();
    void fetchAgriculturalProfiles({
      readToken: sessionToken.readToken,
      request: fetch,
      apiOrigin: process.env.EXPO_PUBLIC_API_URL,
      allowHttp: __DEV__,
      signal: controller.signal,
    }).then((res) => {
      if (controller.signal.aborted) return;
      if (res.kind === 'loaded') {
        setProfileOptions(res.profiles.map((p) => ({ value: p.id, label: p.name })));
      }
    });
    return () => controller.abort();
  }, [isUser, profilesVersion]);

  useEffect(() => {
    if (!isUser) return;
    const controller = new AbortController();
    const profiles = selectedProfiles.length ? selectedProfiles : [''];
    const pageSize = 10;
    const requested = profiles.filter(id => pageNumber === 1 || (profileTotals.current.get(id) ?? Infinity) > (pageNumber - 1) * pageSize);
    void Promise.all(requested.map(agriculturalProfileId => fetchHistoryList({
      filter: { agriculturalProfileId }, pageNumber, pageSize,
      readToken: sessionToken.readToken, request: fetch,
      apiOrigin: process.env.EXPO_PUBLIC_API_URL, allowHttp: __DEV__, signal: controller.signal,
    }))).then(pages => {
      if (controller.signal.aborted) return;
      const failure = pages.find(page => page.kind !== 'loaded');
      setLoading(false);
      if (failure) {
        setError(failure.kind === 'invalid-filter' ? failure.message : 'Không thể tải lịch sử. Vui lòng thử lại.');
        setHasMore(false);
        return;
      }
      const incoming = pages.flatMap((page, index) => {
        if (page.kind !== 'loaded') return [];
        profileTotals.current.set(requested[index], page.totalCount);
        return page.items;
      });
      setTotalCount(profiles.reduce((sum, id) => sum + (profileTotals.current.get(id) ?? 0), 0));
      setError(undefined);
      setHasMore(pages.some(page => page.kind === 'loaded' && page.hasMore));
      setItems(previous => {
        const merged = new Map((pageNumber === 1 ? [] : previous).map(item => [item.id, item]));
        for (const item of incoming) merged.set(item.id, item);
        return Array.from(merged.values()).sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
      });
    }).catch(() => {
      if (!controller.signal.aborted) {
        setLoading(false);
        setHasMore(false);
        setError('Không thể tải lịch sử. Vui lòng thử lại.');
      }
    });
    return () => controller.abort();
  }, [isUser, pageNumber, selectedProfiles, reloadTick, predictionsVersion]);

  const hidden = new Set(deletion?.entries.map(entry => entry.id));
  const visible = items.filter(item => !hidden.has(item.id));
  return (
    <HistoryScreen
      isAuthenticated={isUser}
      items={visible}
      totalCount={totalCount === undefined ? undefined : Math.max(0, totalCount - (items.length - visible.length))}
      loading={loading}
      loadingMore={loading && pageNumber > 1}
      error={error}
      hasMore={hasMore}
      filterOptions={profileOptions}
      selectedFilterValues={selectedProfiles}
      onApplyFilter={(values) => {
        const snapshot = previousView.current;
        const restoring = snapshot && values.length === snapshot.profiles.length && values.every(id => snapshot.profiles.includes(id));
        previousView.current = { profiles: selectedProfiles, items, total: totalCount };
        const matching = values.length
          ? items.filter(item => item.agriculturalProfileId && values.includes(item.agriculturalProfileId))
          : items;
        setItems(restoring ? snapshot.items : matching);
        setTotalCount(restoring ? snapshot.total : undefined);
        setHasMore(false);
        setError(undefined);
        setPageNumber(1);
        setLoading(true);
        setSelectedProfiles(values);
      }}
      onLoadMore={() => {
        setLoading(true);
        setPageNumber((prev) => prev + 1);
      }}
      onRefresh={() => {
        setLoading(true);
        setPageNumber(1);
        setReloadTick((prev) => prev + 1);
      }}
      onDiagnose={() => router.push('/(tabs)/diagnosis')}
      onSelectPrediction={(id) => router.push({ pathname: '/prediction/[id]', params: { id } })}
      onLogin={() => router.push({ pathname: '/login', params: { returnTo: '/(tabs)/history' } })}
    />
  );
}
