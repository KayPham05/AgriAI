import { fetch } from 'expo/fetch';
import { useEffect, useRef, useState } from 'react';

import { fetchCatalogList, isPagedCatalog, type CatalogCategory, type CatalogPage } from './catalogApi';

const EMPTY_PAGE: CatalogPage = { items: [], pageNumber: 0, hasMore: false };

export function useCatalogList(category: CatalogCategory) {
  const [search, setSearch] = useState('');
  const [plantId, setPlantId] = useState('');
  const [diseaseId, setDiseaseId] = useState('');
  const [reload, setReload] = useState(0);
  const [page, setPage] = useState<CatalogPage>(EMPTY_PAGE);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>();
  const request = useRef<{ controller: AbortController; generation: number } | null>(null);
  const generation = useRef(0);
  const paged = isPagedCatalog(category);
  const serverSearch = paged ? search.trim() : '';

  function invalidate() {
    generation.current += 1;
    request.current?.controller.abort();
    request.current = null;
    setPage(EMPTY_PAGE);
    setError(undefined);
    setLoading(true);
  }

  async function load(pageNumber: number, currentGeneration: number) {
    if (request.current) return;
    const controller = new AbortController();
    request.current = { controller, generation: currentGeneration };
    setLoading(true);
    setError(undefined);
    const result = await fetchCatalogList({ category, apiOrigin: process.env.EXPO_PUBLIC_API_URL,
      allowHttp: __DEV__, request: fetch, search: serverSearch, plantId, diseaseId,
      pageNumber, signal: controller.signal });
    if (generation.current !== currentGeneration || controller.signal.aborted) return;
    request.current = null;
    setLoading(false);
    if (result.kind === 'loaded') {
      setPage((previous) => ({ ...result, items: pageNumber === 1 ? result.items
        : [...previous.items, ...result.items.filter((item) => !previous.items.some((old) => old.id === item.id))] }));
    } else if (result.kind === 'error') {
      setError(result.reason === 'configuration' ? 'Chưa cấu hình địa chỉ API hợp lệ.'
        : result.reason === 'timeout' ? 'Máy chủ phản hồi chậm. Vui lòng thử lại.' : 'Không thể tải nội dung. Vui lòng thử lại.');
    }
  }

  useEffect(() => {
    const currentGeneration = ++generation.current;
    const timer = setTimeout(() => { void load(1, currentGeneration); }, serverSearch ? 350 : 0);
    return () => {
      clearTimeout(timer);
      generation.current += 1;
      request.current?.controller.abort();
      request.current = null;
    };
    // load is scoped to this immutable query; page updates must not refetch it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [category, serverSearch, plantId, diseaseId, reload]);

  return {
    ...page, search, plantId, diseaseId, loading, error,
    changeSearch(value: string) {
      if (paged && value.trim() !== serverSearch) invalidate();
      setSearch(value);
    },
    changeFilter(kind: 'plant' | 'disease', value: string) {
      if (value === (kind === 'plant' ? plantId : diseaseId)) return;
      invalidate();
      if (kind === 'plant') setPlantId(value); else setDiseaseId(value);
    },
    retry() { invalidate(); setReload((value) => value + 1); },
    loadMore() { if (!loading && page.hasMore) void load(page.pageNumber + 1, generation.current); },
  };
}
