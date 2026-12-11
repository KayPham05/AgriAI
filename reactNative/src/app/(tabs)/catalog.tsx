import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { CatalogAccess } from '@/features/catalog/CatalogAccess';
import { readCatalogBookmarks } from '@/features/catalog/catalogBookmarks';
import { localCatalogDetail } from '@/features/catalog/localCatalog';
import { CatalogScreen } from '@/features/catalog/screens/CatalogScreen';
import { liveCatalogOrigin } from '@/features/catalog/useCatalogList';

function CatalogHome() {
  const [savedCount, setSavedCount] = useState<number | null>(null);
  useFocusEffect(useCallback(() => {
    let active = true;
    const isLive = liveCatalogOrigin() !== null;
    void readCatalogBookmarks().then((bookmarks) => {
      if (active) {
        setSavedCount(isLive
          ? bookmarks.length
          : bookmarks.filter(({ category, id }) => localCatalogDetail(category, id).kind === 'loaded').length);
      }
    }).catch(() => {
      if (active) setSavedCount(null);
    });
    return () => { active = false; };
  }, []));

  return (
    <CatalogScreen savedCount={savedCount}
      onSelectCategory={(category) => router.push(`/catalog/${category}`)}
      onOpenItem={(category, id) => router.push({ pathname: `/catalog/${category}/[id]`, params: { id } })}
      onOpenSaved={() => router.push('/catalog/saved')} />
  );
}

export default function CatalogRoute() {
  return (
    <CatalogAccess returnTo="/(tabs)/catalog">
      <CatalogHome />
    </CatalogAccess>
  );
}
