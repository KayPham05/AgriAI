import { useState } from 'react';

import type { CatalogCategory } from './catalogApi';
import { localCatalogList } from './localCatalog';

export function useCatalogList(category: CatalogCategory) {
  const [query, setQuery] = useState({ search: '', plantId: '', diseaseId: '', pageNumber: 1 });
  const page = localCatalogList(category, query);
  return {
    ...query, ...page,
    changeSearch(search: string) { setQuery((previous) => ({ ...previous, search, pageNumber: 1 })); },
    changeFilter(kind: 'plant' | 'disease', value: string) {
      setQuery((previous) => ({ ...previous, [kind === 'plant' ? 'plantId' : 'diseaseId']: value, pageNumber: 1 }));
    },
    loadMore() { if (page.hasMore) setQuery((previous) => ({ ...previous, pageNumber: previous.pageNumber + 1 })); },
  };
}
