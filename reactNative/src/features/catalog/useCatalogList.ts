import { useEffect, useMemo, useState } from 'react';

import type { CatalogCategory } from './catalogApi';
import { localCatalogList } from './localCatalog';

const filterFields = { plant: 'plantId', disease: 'diseaseId', group: 'plantGroup', condition: 'conditionType' } as const;
export type CatalogFilterKind = keyof typeof filterFields;
const searchDelayMs = 100;

export function useCatalogList(category: CatalogCategory) {
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState({ search: '', plantId: '', diseaseId: '', plantGroup: '', conditionType: '', pageNumber: 1 });
  useEffect(() => {
    if (!search.trim()) return;
    const timer = setTimeout(() => setQuery(previous => ({ ...previous, search, pageNumber: 1 })), searchDelayMs);
    return () => clearTimeout(timer);
  }, [search]);
  const page = useMemo(() => localCatalogList(category, query), [category, query]);
  return {
    ...query, ...page, search, appliedSearch: query.search, selectedPage: query.pageNumber,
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
    loadMore() { if (page.hasMore) setQuery((previous) => ({ ...previous, pageNumber: previous.pageNumber + 1 })); },
  };
}
