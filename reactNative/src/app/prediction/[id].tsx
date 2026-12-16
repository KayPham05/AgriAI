import { fetch } from 'expo/fetch';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';

import type { PredictionResult } from '@/features/diagnosis/submitPrediction';
import {
  assignPredictionProfile,
  deletePrediction,
  fetchAuthorizedPredictionImage,
  fetchPredictionDetail,
  removePredictionProfile,
} from '@/features/history/predictionDetailApi';
import { usePredictionDeletion } from '@/features/history/PredictionDeletion';
import { PredictionDetailScreen } from '@/features/history/screens/PredictionDetailScreen';
import { fetchAgriculturalProfiles, type AgriculturalProfileItem } from '@/features/profiles/fetchAgriculturalProfiles';
import { sessionToken } from '@/lib/storage/sessionToken';

export default function PredictionDetailRoute() {
  const deletion = usePredictionDeletion();
  const params = useLocalSearchParams<{ id?: string }>();
  const id = typeof params.id === 'string' ? params.id : '';
  const [detail, setDetail] = useState<PredictionResult | null>(null);
  const [loadedImage, setLoadedImage] = useState<{ key: string; uri: string | null } | null>(null);
  const [profiles, setProfiles] = useState<AgriculturalProfileItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState<string>();
  const [reloadTick, setReloadTick] = useState(0);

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
    void fetchPredictionDetail(id, deps(controller.signal)).then((res) => {
      if (controller.signal.aborted || res.kind === 'cancelled') return;
      setLoading(false);
      if (res.kind === 'loaded') {
        setNotFound(false);
        setError(undefined);
        setDetail(res.detail);
      } else if (res.kind === 'not-found') {
        setNotFound(true);
      } else {
        setError('Không thể tải chi tiết kết quả.');
      }
    });
    void fetchAgriculturalProfiles(deps(controller.signal)).then((res) => {
      if (!controller.signal.aborted && res.kind === 'loaded') setProfiles(res.profiles);
    });
    return () => controller.abort();
  }, [id, reloadTick, deps]);

  const activeImageId = detail?.images.find((img) => !img.isExpired)?.id;
  const detailId = detail?.id;
  const imageKey = detailId && activeImageId ? `${detailId}:${activeImageId}` : null;

  useEffect(() => {
    if (!detailId || !activeImageId || !imageKey) return;
    const controller = new AbortController();
    void fetchAuthorizedPredictionImage(detailId, activeImageId, {
      readToken: sessionToken.readToken,
      request: fetch,
      apiOrigin: process.env.EXPO_PUBLIC_API_URL,
      allowHttp: __DEV__,
      signal: controller.signal,
    }).then((uri) => {
      if (!controller.signal.aborted) setLoadedImage({ key: imageKey, uri });
    });
    return () => controller.abort();
  }, [detailId, activeImageId, imageKey]);

  const imageDataUri = imageKey && loadedImage?.key === imageKey ? (loadedImage.uri ?? undefined) : undefined;
  const imageStatus = !imageKey
    ? 'error'
    : loadedImage?.key !== imageKey
      ? 'loading'
      : imageDataUri
        ? 'ready'
        : 'error';

  return (
    <PredictionDetailScreen
      detail={detail}
      loading={loading}
      notFound={notFound}
      error={error}
      imageUrl={imageDataUri}
      imageStatus={imageStatus}
      profiles={profiles}
      onRetry={() => {
        setLoading(true);
        setReloadTick((prev) => prev + 1);
      }}
      onAssignProfile={async (nextProfileId) => {
        if (!detail) return { kind: 'error', reason: 'service' };
        const res = nextProfileId
          ? await assignPredictionProfile(detail.id, nextProfileId, deps())
          : detail.agriculturalProfileId
            ? await removePredictionProfile(detail.id, detail.agriculturalProfileId, deps())
            : ({ kind: 'ok' } as const);
        if (res.kind === 'ok') setReloadTick((prev) => prev + 1);
        return res;
      }}
      onDelete={deletion && detail ? async () => {
        deletion.schedule(detail.id, signal => deletePrediction(detail.id, deps(signal)));
        return { kind: 'ok' };
      } : undefined}
      onDeleted={() => router.dismissTo('/(tabs)/history')}
      onDiagnose={() => router.push('/(tabs)/diagnosis')}
      onOpenReference={(category, id) => router.push({
        pathname: category === 'diseases' ? '/catalog/diseases/[id]' : '/catalog/medicines/[id]',
        params: { id },
      })}
      onBack={() => router.back()}
    />
  );
}
