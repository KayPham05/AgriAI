'use client';

import { useEffect, use } from 'react';
import { useRouter } from 'next/navigation';
import { getDetailPath } from '@/lib/appRoutes';
import { catalogRequest, loadAllPairs, type CatalogRecord } from '@/services/knowledgeApi';

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    Promise.all([
      catalogRequest<CatalogRecord>(`/api/knowledge-documents/${encodeURIComponent(id)}`, {
        signal,
      }),
      loadAllPairs(undefined, signal),
    ])
      .then(([record, pairs]) => {
        if (signal.aborted) return;
        const diseaseIds = new Set(
          pairs
            .filter(
              (pair) =>
                pair.isActive &&
                pair.diseaseIsActive !== false &&
                pair.plantIsActive !== false &&
                record.plantDiseaseIds?.includes(pair.id),
            )
            .map((pair) => pair.diseaseId),
        );
        const diseaseId = diseaseIds.size === 1 ? diseaseIds.values().next().value : undefined;
        router.replace(diseaseId ? getDetailPath('diseases', diseaseId) : '/diseases');
      })
      .catch(() => {
        if (!signal.aborted) router.replace('/diseases');
      });
    return () => controller.abort();
  }, [id, router]);
  return (
    <p role="status" className="p-6">
      Đang mở thông tin bệnh…
    </p>
  );
}
