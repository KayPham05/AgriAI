import { useCallback, useEffect, useMemo, useState } from 'react';

import {
  catalogOrigin,
  fetchCatalogList,
  isPagedCatalog,
  matchCatalogName,
  type CatalogCategory,
  type CatalogItem,
} from './catalogApi';
import { localCatalogList } from './localCatalog';

const filterFields = { plant: 'plantId', disease: 'diseaseId', group: 'plantGroup', condition: 'conditionType' } as const;
export type CatalogFilterKind = keyof typeof filterFields;
const searchDelayMs = 100;

export function liveCatalogOrigin(): string | null {
  return catalogOrigin(process.env.EXPO_PUBLIC_API_URL, typeof __DEV__ !== 'undefined' && __DEV__);
}

export function useCatalogList(category: CatalogCategory) {
  const origin = liveCatalogOrigin();
  const isLive = origin !== null;
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState({ search: '', plantId: '', diseaseId: '', plantGroup: '', conditionType: '', pageNumber: 1 });
  const [reloadKey, setReloadKey] = useState(0);
  const paged = isPagedCatalog(category);
  const requestPage = paged ? query.pageNumber : 1;
  const requestKey = `${category}:${paged ? query.search : ''}:${paged ? query.plantId : ''}:${paged ? query.diseaseId : ''}:${requestPage}:${reloadKey}`;
  const [remote, setRemote] = useState<{ key: string; items: CatalogItem[]; hasMore: boolean; error: boolean }>({
    key: '',
    items: [],
    hasMore: false,
    error: false,
  });

  useEffect(() => {
    if (!search.trim()) return;
    const timer = setTimeout(() => setQuery(previous => ({ ...previous, search, pageNumber: 1 })), searchDelayMs);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    if (!origin) return;
    const controller = new AbortController();

    void fetchCatalogList({
      category,
      apiOrigin: origin,
      allowHttp: typeof __DEV__ !== 'undefined' && __DEV__,
      request: fetch,
      search: paged ? query.search : undefined,
      plantId: paged ? query.plantId : undefined,
      diseaseId: paged ? query.diseaseId : undefined,
      pageNumber: requestPage,
      signal: controller.signal,
    }).then((result) => {
      if (controller.signal.aborted || result.kind === 'cancelled') return;
      if (result.kind === 'loaded') {
        setRemote(previous => ({
          key: requestKey,
          items: paged && requestPage > 1 ? [...previous.items, ...result.items] : result.items,
          hasMore: result.hasMore,
          error: false,
        }));
      } else {
        setRemote(previous => ({ ...previous, key: requestKey, error: true }));
      }
    });

    return () => controller.abort();
  }, [origin, category, paged, query.search, query.plantId, query.diseaseId, requestPage, requestKey]);

  const localPage = useMemo(() => (isLive ? null : localCatalogList(category, query)), [isLive, category, query]);
  const remoteLoading = isLive && remote.key !== requestKey;
  const remoteItems = useMemo(
    () => (remoteLoading && requestPage === 1 ? [] : remote.items),
    [remoteLoading, requestPage, remote.items],
  );

  const liveItems = useMemo(() => {
    if (!isLive) return [];
    if (paged) return remoteItems;
    return remoteItems.filter((item) => {
      const matchesSearch = !query.search.trim() || matchCatalogName(item, query.search);
      const matchesCondition = category !== 'diseases' || !query.conditionType || item.subtitle === query.conditionType;
      return matchesSearch && matchesCondition;
    });
  }, [isLive, paged, category, remoteItems, query.search, query.conditionType]);

  const retry = useCallback(() => setReloadKey(value => value + 1), []);

  const items = isLive ? liveItems : (localPage?.items ?? []);
  const hasMore = isLive ? (remoteLoading && requestPage === 1 ? false : remote.hasMore) : (localPage?.hasMore ?? false);

  return {
    ...query,
    items,
    hasMore,
    isLive,
    loading: remoteLoading,
    error: isLive ? (!remoteLoading && remote.error) : false,
    retry,
    search,
    appliedSearch: query.search,
    selectedPage: query.pageNumber,
    changeSearch(value: string) {
      setSearch(value);
      if (!value.trim()) setQuery(previous => ({ ...previous, search: '', pageNumber: 1 }));
    },
    changePage(pageNumber: number) { setQuery((previous) => ({ ...previous, pageNumber })); },
    changeFilter(kind: CatalogFilterKind, value: string) {
      setQuery((previous) => ({ ...previous, [filterFields[kind]]: value, pageNumber: 1 }));
    },
    clearFilters() {
      setQuery(previous => ({ ...previous, plantId: '', diseaseId: '', plantGroup: '', conditionType: '', pageNumber: 1 }));
    },
    loadMore() { if (hasMore) setQuery((previous) => ({ ...previous, pageNumber: previous.pageNumber + 1 })); },
  };
}
