import { fetch } from 'expo/fetch';
import { useEffect, useState } from 'react';

import { fetchCatalogRelations, type CatalogPair } from './catalogDetailApi';

/** One public relation scan per disease list, rather than one request per row. */
export function useDiseasePhotoPairs(enabled: boolean) {
  const [pairs, setPairs] = useState<CatalogPair[]>([]);
  const [failed, setFailed] = useState(false);
  const [reload, setReload] = useState(0);
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    async function load() {
      let collected: CatalogPair[] = [];
      for (let pageNumber = 1; !controller.signal.aborted; pageNumber += 1) {
        const result = await fetchCatalogRelations({ apiOrigin: process.env.EXPO_PUBLIC_API_URL, allowHttp: __DEV__, request: fetch, pageNumber, signal: controller.signal });
        if (controller.signal.aborted) return;
        if (result.kind !== 'loaded') { setFailed(true); return; }
        collected = [...collected, ...result.pairs];
        setPairs(collected);
        if (!result.hasMore) { setFailed(false); return; }
      }
    }
    void load();
    return () => controller.abort();
  }, [enabled, reload]);
  return { pairs, failed, retry: () => { setFailed(false); setReload((value) => value + 1); } };
}
