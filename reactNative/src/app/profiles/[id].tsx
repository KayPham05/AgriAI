import { fetch } from 'expo/fetch';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';

import { fetchHistoryList, type HistoryListItem } from '@/features/history/fetchHistoryList';
import { fetchAuthorizedPredictionImage } from '@/features/history/predictionDetailApi';
import type { AgriculturalProfileItem } from '@/features/profiles/fetchAgriculturalProfiles';
import {
  deleteAgriculturalProfile,
  fetchAgriculturalProfileById,
} from '@/features/profiles/profileMutations';
import { AgriculturalProfileDetailScreen } from '@/features/profiles/screens/AgriculturalProfileDetailScreen';
import { useRealtimeVersion } from '@/features/realtime/RealtimeEventsProvider';
import { sessionToken } from '@/lib/storage/sessionToken';

export default function AgriculturalProfileDetailRoute() {
  const params = useLocalSearchParams<{ id?: string }>();
  const id = typeof params.id === 'string' ? params.id : '';
  const [profile, setProfile] = useState<AgriculturalProfileItem | null>(null);
  const [historyItems, setHistoryItems] = useState<HistoryListItem[]>([]);
  const [pageNumber, setPageNumber] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState<string>();
  const [reloadTick, setReloadTick] = useState(0);
  const profilesVersion = useRealtimeVersion('profiles');
  const predictionsVersion = useRealtimeVersion('predictions');

  const deps = useCallback(
    (signal?: AbortSignal) => ({
      readToken: sessionToken.readToken,
      request: fetch,
      apiOrigin: process.env.EXPO_PUBLIC_API_URL,
      allowHttp: __DEV__,
      signal,
    }),
    [],
  );

  useEffect(() => {
    const controller = new AbortController();
    void fetchAgriculturalProfileById(id, deps(controller.signal)).then((res) => {
      if (controller.signal.aborted || res.kind === 'cancelled') return;
      setLoading(false);
      if (res.kind === 'loaded') {
        setNotFound(false);
        setError(undefined);
        setProfile(res.profile);
      } else if (res.kind === 'not-found') {
        setNotFound(true);
      } else {
        setError('Không thể tải thông tin hồ sơ.');
      }
    });
    return () => controller.abort();
  }, [id, reloadTick, deps, profilesVersion, predictionsVersion]);

  useEffect(() => {
    if (!id) return;
    const controller = new AbortController();
    void fetchHistoryList({
      filter: { agriculturalProfileId: id },
      pageNumber,
      ...deps(controller.signal),
    }).then((res) => {
      if (controller.signal.aborted || res.kind === 'cancelled') return;
      setLoadingMore(false);
      if (res.kind === 'loaded') {
        setHasMore(res.hasMore);
        setHistoryItems((prev) => (res.pageNumber === 1 ? res.items : [...prev, ...res.items]));
        const withImages = res.items.filter(
          (item): item is HistoryListItem & { imageId: string } => !item.isImageExpired && Boolean(item.imageId),
        );
        if (withImages.length > 0) {
          void Promise.all(
            withImages.map(async (item) => {
              const uri = await fetchAuthorizedPredictionImage(item.id, item.imageId, deps(controller.signal));
              return [item.id, uri] as const;
            }),
          ).then((entries) => {
            if (controller.signal.aborted) return;
            const uriById = new Map(entries.filter((entry): entry is readonly [string, string] => Boolean(entry[1])));
            if (uriById.size === 0) return;
            setHistoryItems((current) =>
              current.map((item) => {
                const imageUri = uriById.get(item.id);
                return imageUri ? { ...item, imageUri } : item;
              }),
            );
          });
        }
      }
    });
    return () => controller.abort();
  }, [id, pageNumber, reloadTick, deps, predictionsVersion]);

  return (
    <AgriculturalProfileDetailScreen
      profile={profile}
      historyItems={historyItems}
      loading={loading}
      notFound={notFound}
      error={error}
      hasMoreHistory={hasMore}
      loadingMoreHistory={loadingMore}
      onLoadMoreHistory={() => {
        setLoadingMore(true);
        setPageNumber((prev) => prev + 1);
      }}
      onRetry={() => {
        setLoading(true);
        setReloadTick((prev) => prev + 1);
      }}
      onEdit={() => router.push({ pathname: '/profiles/editor', params: { id } })}
      onSelectPrediction={(predictionId) => router.push({ pathname: '/prediction/[id]', params: { id: predictionId } })}
      onDelete={() => deleteAgriculturalProfile(id, deps())}
      onDeleted={() => router.replace('/profiles')}
      onBack={() => router.back()}
    />
  );
}
